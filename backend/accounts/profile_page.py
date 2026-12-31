"""One payload for /profile.

The page used to wait on seven authenticated calls. Each one paid for token
verification and a worker slot, so opening My profile queued behind itself.
This view gathers the same GETs in one request.
"""

from rest_framework import permissions
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from affiliations.views import AffiliationMineView
from orgs.views import OrgListView

from .onboarding_views import OnboardingView
from .views import (
    InvestorBadgeEmbedView,
    InvestorVitalityView,
    MeView,
    SelfDeclaredExperienceListCreateView,
)


def _view_get(view_cls, request, fallback=None):
    view = view_cls()
    view.request = request
    view.args = ()
    view.kwargs = {}
    view.format_kwarg = None
    view.headers = {}
    try:
        view.initial(request)
    except (PermissionDenied, NotAuthenticated):
        return fallback
    try:
        return view.get(request).data
    except PermissionDenied:
        return fallback


class ProfilePageView(APIView):
    """GET /api/me/profile-page/ — everything `/profile` reads."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "me": _view_get(MeView, request),
                "orgs": _view_get(OrgListView, request, fallback=[]),
                "vitality": _view_get(InvestorVitalityView, request, fallback=None),
                "experiences": _view_get(SelfDeclaredExperienceListCreateView, request, fallback=[]),
                "affiliations": _view_get(AffiliationMineView, request, fallback={"items": []}),
                "onboarding": _view_get(OnboardingView, request, fallback=None),
                "badge_embed": _view_get(InvestorBadgeEmbedView, request, fallback=None),
            }
        )
