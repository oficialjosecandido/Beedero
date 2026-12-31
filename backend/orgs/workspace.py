"""One payload for the organisation workspace.

The dashboard used to open with seventeen authenticated calls. Each one
verified the Firebase token, opened a row-level-security transaction and
occupied a gunicorn worker, so a single navigation queued behind itself.
This view does that work once and reuses the same GET handlers the
individual endpoints already expose.
"""

from django.http import Http404
from rest_framework import permissions
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.views import MeView
from affiliations.views import OrgAffiliationsListCreateView, OrgTeamInvitesView
from billing.views import OrgBillingView
from credibility.views import BadgeEmbedView, VitalityView
from jobs.views import OrgJobsListCreateView
from social.views import UserAttendingEventsView

from .permissions import IsOrgMember, OrgLookupMixin
from .views import (
    FeedPostView,
    OrgInviteListCreateView,
    OrgMembersView,
    OrgOnboardingView,
    OrgPostingStatusView,
    OrgProfileView,
    OrgStatsView,
    RoundOpenView,
    SectionListView,
)


def _view_get(view_cls, request, fallback=None, **kwargs):
    """Run another view's GET against this request, keeping its permissions."""
    view = view_cls()
    view.request = request
    view.args = ()
    view.kwargs = kwargs
    view.format_kwarg = None
    view.headers = {}
    try:
        view.initial(request, **kwargs)
    except (PermissionDenied, NotAuthenticated):
        return fallback
    try:
        return view.get(request, **kwargs).data
    except PermissionDenied:
        return fallback


class OrgWorkspaceView(OrgLookupMixin, APIView):
    """GET /api/orgs/<slug>/workspace/ — everything `/dashboard/<slug>` reads."""

    permission_classes = [permissions.IsAuthenticated, IsOrgMember]

    def get(self, request, slug):
        profile = _view_get(OrgProfileView, request, slug=slug)
        if profile is None:
            raise Http404

        members = _view_get(OrgMembersView, request, fallback=[], slug=slug)
        me = _view_get(MeView, request)
        membership_role = next(
            (item.get("role") for item in (me or {}).get("memberships") or [] if item.get("org") == slug),
            None,
        )
        email = ((me or {}).get("email") or "").lower()
        listed_role = next(
            (member.get("role") for member in members if (member.get("email") or "").lower() == email),
            None,
        )
        can_manage = (membership_role or listed_role) in ("owner", "admin")

        attending_request = request
        if "exclude_org" not in request.query_params:
            # Dashboard calendar hides events this organisation already hosts.
            query = request._request.GET.copy()
            query["exclude_org"] = slug
            request._request.GET = query

        payload = {
            "profile": profile,
            "sections": _view_get(SectionListView, request, fallback=[], slug=slug),
            "stats": _view_get(OrgStatsView, request, fallback={}, slug=slug),
            "members": members,
            "me": me,
            "feed": _view_get(FeedPostView, request, fallback={"items": []}, slug=slug),
            "rounds": _view_get(RoundOpenView, request, fallback=[], slug=slug),
            "onboarding": _view_get(OrgOnboardingView, request, fallback=None, slug=slug),
            "attending_events": _view_get(UserAttendingEventsView, attending_request, fallback=[]),
            "posting_status": _view_get(OrgPostingStatusView, request, fallback=None, slug=slug),
            "billing": _view_get(OrgBillingView, request, fallback=None, slug=slug),
            "invites": [],
            "badge_embed": None,
            "vitality": None,
            "jobs": {"items": []},
            "affiliations": {"items": []},
            "team_invites": {"items": [], "quota": None},
        }
        if can_manage:
            payload.update(
                {
                    "invites": _view_get(OrgInviteListCreateView, request, fallback=[], slug=slug),
                    "badge_embed": _view_get(BadgeEmbedView, request, fallback=None, slug=slug),
                    "vitality": _view_get(VitalityView, request, fallback=None, slug=slug),
                    "jobs": _view_get(OrgJobsListCreateView, request, fallback={"items": []}, slug=slug),
                    "affiliations": _view_get(
                        OrgAffiliationsListCreateView, request, fallback={"items": []}, slug=slug
                    ),
                    "team_invites": _view_get(
                        OrgTeamInvitesView, request, fallback={"items": [], "quota": None}, slug=slug
                    ),
                }
            )
        return Response(payload)
