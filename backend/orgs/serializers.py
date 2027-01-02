import logging
from collections import defaultdict

from django.db import transaction
from rest_framework import serializers

from .constants import ACTIVITY_KINDS, SectionKind
from .models import (
    FundraiseRound,
    MembershipSkill,
    Organization,
    OrgFollow,
    OrgInvite,
    OrgMembership,
    OrgSection,
    RestrictedAccessLog,
    Visibility,
    VisibilityGrant,
)
from .team import serialize_team_members
from .visibility import VisibilityResolver

logger = logging.getLogger(__name__)


def org_summaries(orgs):
    """`_org_summary` for a list, without a query per row.

    `credibility_level` is derived from live Verification rows, so every
    summary in a list used to cost its own query. Priming resolves the whole
    page in one, and `_org_summary` then reads the cached value.
    """
    from credibility.levels import prime_credibility_levels

    return [_org_summary(org) for org in prime_credibility_levels(orgs)]


def _org_summary(org):
    from credibility.levels import credibility_level

    return {
        "slug": org.slug,
        "name": org.name,
        "one_liner": org.one_liner,
        "status": org.status,
        "kind": org.kind,
        "stage": org.stage,
        "sector": org.sector,
        "geo": org.geo,
        "logo": org.logo.url if org.logo else None,
        "is_verified": org.is_verified,
        "is_fundraising": org.is_fundraising,
        "open_to_loan": org.open_to_loan,
        "credibility_level": credibility_level(org),
    }


class OrgProfileSerializer:
    """Layer 3 (§3.3): the output schema is built from what the
    resolver authorized — never by trimming a complete object."""

    def __init__(self, org, resolver: VisibilityResolver, request=None):
        self.org = org
        self.resolver = resolver
        self.request = request

    def data(self) -> dict:
        fields = list(self.resolver.visible_fields().select_related("section"))
        self._log_restricted(fields)
        sections = defaultdict(dict)
        for f in fields:
            sections[f.section.kind][f.key] = f.value
        viewer = self.resolver.viewer
        viewer_is_member = self.resolver.is_member
        viewer_is_following = False
        if viewer and getattr(viewer, "is_authenticated", False):
            viewer_is_following = OrgFollow.objects.filter(user=viewer, org=self.org).exists()
        return {
            "org": _org_summary(self.org),
            "sections": sections,
            "team_members": serialize_team_members(self.org),
            "viewer_is_following": viewer_is_following,
            "viewer_is_member": viewer_is_member,
        }

    def _log_restricted(self, fields):
        # §2.5: logs who opened which restricted field, when. Does not log
        # members viewing their own org's fields — that's not third-party access.
        viewer = self.resolver.viewer
        if not viewer or not getattr(viewer, "is_authenticated", False) or self.resolver.is_member:
            return
        ip = self.request.META.get("REMOTE_ADDR") if self.request else None
        logs = [
            RestrictedAccessLog(
                viewer=viewer, org=self.org, field_key=f.key, section_kind=f.section.kind, ip=ip
            )
            for f in fields
            if f.visibility == Visibility.RESTRICTED
        ]
        if not logs:
            return
        # A savepoint, not the request's outer transaction (opened by
        # RLSViewerMiddleware): a write failure here is a logging problem,
        # not a reason to fail the profile read that already succeeded — and
        # without the savepoint, an error here would abort the whole
        # transaction for everything else still to run in this request.
        try:
            with transaction.atomic():
                RestrictedAccessLog.objects.bulk_create(logs)
        except Exception:
            logger.exception("Failed to write restricted-access audit log for org=%s", self.org.id)


class VisibilityGrantSerializer(serializers.ModelSerializer):
    class Meta:
        model = VisibilityGrant
        fields = [
            "id",
            "org",
            "section",
            "field",
            "principal_type",
            "principal_id",
            "granted_by",
            "granted_at",
            "expires_at",
        ]
        read_only_fields = ["org", "granted_by", "granted_at"]

    def validate(self, attrs):
        if not attrs.get("section") and not attrs.get("field"):
            raise serializers.ValidationError("The grant needs a section or a field.")
        return attrs


class FundraiseRoundSerializer(serializers.ModelSerializer):
    class Meta:
        model = FundraiseRound
        fields = [
            "id",
            "org",
            "valuation",
            "ask_amount",
            "raised_amount",
            "use_of_funds",
            "stage",
            "interest_rate",
            "interest_negotiable",
            "is_open",
            "opened_at",
            "closed_at",
        ]
        read_only_fields = ["org", "raised_amount", "is_open", "opened_at", "closed_at"]

    def validate(self, attrs):
        stage = attrs.get("stage")
        if stage == FundraiseRound.Stage.LOAN:
            errors = {}
            ask = attrs.get("ask_amount")
            rate = attrs.get("interest_rate")
            if ask in (None, "") or ask <= 0:
                errors["ask_amount"] = ["A loan needs an ask."]
            if rate in (None, ""):
                errors["interest_rate"] = ["A loan needs an interest rate."]
            elif rate <= 0:
                errors["interest_rate"] = ["The interest rate must be greater than zero."]
            attrs.setdefault("interest_negotiable", False)
            if errors:
                raise serializers.ValidationError(errors)
            attrs["valuation"] = None
        else:
            if attrs.get("interest_rate") not in (None, ""):
                raise serializers.ValidationError(
                    {"interest_rate": ["An interest rate belongs to a loan."]}
                )
            attrs["interest_rate"] = None
            attrs["interest_negotiable"] = False
            if stage == FundraiseRound.Stage.SAFE:
                errors = {}
                ask = attrs.get("ask_amount")
                valuation = attrs.get("valuation")
                if ask in (None, "") or ask <= 0:
                    errors["ask_amount"] = ["A SAFE needs an ask."]
                if valuation in (None, "") or valuation <= 0:
                    errors["valuation"] = ["A SAFE needs a valuation cap."]
                if errors:
                    raise serializers.ValidationError(errors)
        use_of_funds = attrs.get("use_of_funds")
        if isinstance(use_of_funds, str):
            attrs["use_of_funds"] = use_of_funds.strip()
        return attrs


class FeedPostSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=[(k.value, k.label) for k in ACTIVITY_KINDS])
    title = serializers.CharField(max_length=200)
    body = serializers.CharField(allow_blank=True, required=False, default="")
    occurred_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField(required=False, allow_null=True)
    image = serializers.ImageField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs.get("image") and attrs.get("kind") == SectionKind.MILESTONES:
            raise serializers.ValidationError({"image": "Milestones cannot include photos."})
        ends_at = attrs.get("ends_at")
        if ends_at and attrs.get("kind") == SectionKind.EVENTS and ends_at <= attrs["occurred_at"]:
            raise serializers.ValidationError({"ends_at": "End time must be after the start time."})
        return attrs

    def create(self, org: "Organization"):
        from .services import create_activity

        section = OrgSection.objects.get(org=org, kind=self.validated_data["kind"])
        return create_activity(
            org=org,
            kind=self.validated_data["kind"],
            title=self.validated_data["title"],
            body=self.validated_data.get("body", ""),
            occurred_at=self.validated_data["occurred_at"],
            ends_at=self.validated_data.get("ends_at"),
            image=self.validated_data.get("image"),
            visibility=section.visibility,
        )


class MembershipSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = MembershipSkill
        fields = ["id", "skill", "status", "confirmed_at"]
        read_only_fields = ["id", "status", "confirmed_at"]


class OrgMembershipSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.SerializerMethodField()
    profile_picture = serializers.SerializerMethodField()
    handle = serializers.SerializerMethodField()
    skills = MembershipSkillSerializer(source="skills_used", many=True, read_only=True)

    class Meta:
        model = OrgMembership
        fields = [
            "id",
            "email",
            "full_name",
            "profile_picture",
            "handle",
            "role",
            "title",
            "description",
            "started_on",
            "ended_on",
            "details_status",
            "skills",
        ]
        read_only_fields = [
            "id",
            "email",
            "full_name",
            "profile_picture",
            "handle",
            "role",
            "started_on",
            "ended_on",
            "details_status",
            "skills",
        ]

    def get_full_name(self, obj):
        profile = getattr(obj.user, "investorprofile", None)
        return (profile.full_name if profile and profile.full_name else None) or obj.user.email

    def get_profile_picture(self, obj):
        profile = getattr(obj.user, "investorprofile", None)
        if not profile or not profile.profile_picture:
            return None
        try:
            return profile.profile_picture.url
        except ValueError:
            return None

    def get_handle(self, obj):
        profile = getattr(obj.user, "investorprofile", None)
        if profile and profile.handle and profile.is_complete:
            return profile.handle
        return None


class OrgFieldWriteSerializer(serializers.Serializer):
    """P1.1: `SectionFieldView.put` used to accept `value=None` (-> IntegrityError
    500) and arbitrary `visibility` strings (-> a state no RLS policy
    recognizes, silently unenforceable)."""

    value = serializers.JSONField()
    visibility = serializers.ChoiceField(choices=Visibility.choices, required=False)


class OrgPatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ["name", "one_liner", "stage", "sector", "geo"]
        extra_kwargs = {f: {"required": False} for f in fields}


class OrgInviteSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrgInvite
        fields = [
            "id",
            "token",
            "role",
            "created_at",
            "revoked_at",
            "expires_at",
            "max_uses",
            "uses_count",
            "is_active",
        ]
        read_only_fields = [
            "id",
            "token",
            "created_at",
            "revoked_at",
            "expires_at",
            "max_uses",
            "uses_count",
            "is_active",
        ]
