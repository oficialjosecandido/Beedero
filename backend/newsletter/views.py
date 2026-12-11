"""Public newsletter endpoints. Composing and sending lives in the Nexus
(nexus/newsletter.py); the old /admin/newsletter/ page redirects there."""

from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from beedero.admin_access import kpi_admin_required

from .sending import record_open, unsubscribe

# 1x1 transparent GIF. Same bytes as the digest open pixel.
_TRANSPARENT_GIF = (
    b"\x47\x49\x46\x38\x39\x61\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00"
    b"\xff\xff\xff\x21\xf9\x04\x01\x00\x00\x00\x00\x2c\x00\x00\x00\x00"
    b"\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3b"
)


class UnsubscribeView(APIView):
    """POST, no account needed — the signed token is the only credential.

    Two callers: the /unsubscribe page (the link in the email) and mail apps
    using one-click unsubscribe (RFC 8058), which POST to the List-Unsubscribe
    URL with the token in the query string."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        token = request.query_params.get("token") or request.data.get("token", "")
        delivery = unsubscribe(token)
        return Response({"unsubscribed": True, "email": delivery.email})


class OpenPixelView(APIView):
    """GET, no auth — the 1x1 image in each sent email. One open per person."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        record_open(request.query_params.get("token", ""))
        response = HttpResponse(_TRANSPARENT_GIF, content_type="image/gif")
        response["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        return response


@kpi_admin_required
def newsletter_moved(request, *args, **kwargs):
    """The old Django-admin page sent to every account without asking for
    consent. Its job moved to the Nexus, which only sends the newsletter to
    people who opted in."""
    return HttpResponseRedirect(f"{settings.FRONTEND_URL.rstrip('/')}/beedero-nexus/newsletter")
