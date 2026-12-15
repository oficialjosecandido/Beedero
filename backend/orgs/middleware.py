import re

import sentry_sdk
from django.db import IntegrityError, connection, transaction
from django.http import JsonResponse

from accounts.firebase_auth import FirebaseIDTokenAuthentication

_CONSTRAINT_NAME = re.compile(r'constraint "([^"]+)"')

_authentication = FirebaseIDTokenAuthentication()

# Routes that never read viewer-scoped, RLS-protected data: `public_profile()`
# (orgs/public.py, §3.4) hardcodes `visibility=public` into the query itself
# rather than relying on the DB session. Skipping the JWT-auth attempt and the
# request-wide transaction for them is a pure perf win, not a weaker
# guarantee — public rows pass the `field_visibility` policy regardless of
# whether `beedero.viewer_id` is set (docs/rls_postgres.sql: the
# `visibility = 'public'` clause doesn't reference it).
_RLS_EXEMPT_PATH_PREFIXES = (
    "/api/public/",
    "/api/billing/stripe/webhook/",
)


def _authenticated_user(request):
    """The Firebase user on this request, or None.

    DRF's authentication classes only run inside APIView.dispatch(), which
    is deeper in the call stack than any middleware's "before" processing —
    so by the time this middleware runs, the plain Django `request.user` set
    by AuthenticationMiddleware is AnonymousUser for every JWT-authenticated
    request (this app has no session-based auth on the API). Re-running the
    same authenticator here is the only way to know the real viewer this early.
    Django admin is the exception: no bearer token, and `request.user` is the
    session user.
    """
    try:
        result = _authentication.authenticate(request)
    except Exception:
        # Includes AuthenticationFailed on a bad/expired token: viewer 0 means
        # "anonymous" to the RLS policies, and DRF raises the real 401 later.
        return None
    if result is None:
        return None
    user, _token = result
    return user


def _staff_bypass(request, firebase_user) -> bool:
    """Whether this request may see past row-level security.

    Django emulates ON DELETE CASCADE in Python. Those DELETEs are ordinary
    statements, so they obey the policies. A staff member deleting someone
    from the Nexus (or from /admin/) has to be able to remove that person's
    messages and connections, or the parent delete breaks the foreign key
    and the API answers with an HTML 500.

    The same person using the product must stay a normal viewer. The bypass
    is only on the two staff surfaces.
    """
    if request.path.startswith("/api/nexus/"):
        return bool(firebase_user and firebase_user.is_staff)
    if request.path.startswith("/admin/"):
        session_user = getattr(request, "user", None)
        return bool(session_user and getattr(session_user, "is_authenticated", False) and session_user.is_staff)
    return False


class RLSViewerMiddleware:
    """Layer 1 (defense in depth, §3.1).

    Injects the current viewer as a session GUC so Postgres RLS policies
    (backend/docs/rls_postgres.sql) can read it. It's a no-op outside of
    Postgres.

    Wraps the whole request in a transaction: `SET LOCAL` only lasts for the
    current transaction, and Django runs each statement in its own
    autocommit transaction unless one is explicitly opened — without this,
    the setting evaporates before the view's own queries ever run it.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if connection.vendor != "postgresql":
            return self.get_response(request)
        if request.path.startswith(_RLS_EXEMPT_PATH_PREFIXES):
            return self.get_response(request)
        firebase_user = _authenticated_user(request)
        viewer_id = firebase_user.id if firebase_user is not None else 0
        # /admin/ is session-authenticated, so the viewer id above is 0 there and
        # every FORCE-RLS table reads as empty. Harmless while browsing, fatal
        # on delete: Django emulates cascade in Python, that DELETE obeys the
        # policies and removes nothing, and the parent delete then breaks the
        # foreign key at COMMIT — an HTML 500, which the Nexus shows as
        # "server returned HTML". The `staff_bypass` policies read this GUC.
        # Reading is_staff off request.user misses every Nexus call: that user
        # is still AnonymousUser here, because the Firebase token is only
        # resolved above.
        is_staff = _staff_bypass(request, firebase_user)
        try:
            with transaction.atomic():
                with connection.cursor() as cursor:
                    cursor.execute("SET LOCAL beedero.viewer_id = %s", [viewer_id])
                    cursor.execute(
                        "SELECT set_config('beedero.is_staff', %s, true)",
                        ["1" if is_staff else "0"],
                    )
                response = self.get_response(request)
        except IntegrityError as exc:
            # The foreign key is checked at COMMIT, after the view has already
            # built a 200. Django would turn that into an HTML 500, which the
            # Nexus reports as "returned HTML instead of JSON". The constraint
            # name is the only clue to which row refused; the page is staff-only.
            if not request.path.startswith("/api/"):
                raise
            sentry_sdk.capture_exception(exc)
            detail = "The database refused this because a related record could not be removed."
            match = _CONSTRAINT_NAME.search(str(exc))
            if match:
                detail = f"{detail} ({match.group(1)})"
            return JsonResponse({"detail": detail}, status=500)
        return response


class PrivateCacheMiddleware:
    """§7: authenticated responses never in shared cache."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            response["Cache-Control"] = "private, no-store"
        return response
