from unittest.mock import patch

import pytest
from django.db import IntegrityError, connection
from django.test import RequestFactory
from rest_framework.test import APIClient

from accounts.models import InvestorProfile, User
from orgs.constants import SectionKind
from orgs.middleware import RLSViewerMiddleware
from orgs.models import OrgField, Organization, OrgSection, Visibility, VisibilityGrant


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def org(db):
    return Organization.objects.create(slug="acme", name="Acme", status=Organization.Status.LIVE)


@pytest.fixture
def outsider_with_grant(db, org):
    user = User.objects.create_user(username="grantee", password="x")
    section = org.sections.get(kind=SectionKind.ABOUT)
    field = OrgField.objects.create(
        section=section, key="secret", value="shh", visibility=Visibility.RESTRICTED
    )
    VisibilityGrant.objects.create(
        org=org, field=field, principal_type=VisibilityGrant.Principal.USER, principal_id=str(user.id)
    )
    return user


@pytest.mark.django_db
def test_middleware_skips_viewer_lookup_for_exempt_paths():
    middleware = RLSViewerMiddleware(get_response=lambda r: "ok")
    with patch("orgs.middleware._authenticated_user") as mock_user:
        response = middleware(RequestFactory().post("/api/public/orgs/acme/"))
        assert response == "ok"
        mock_user.assert_not_called()


@pytest.mark.django_db
def test_middleware_resolves_viewer_for_non_exempt_paths():
    middleware = RLSViewerMiddleware(get_response=lambda r: "ok")
    with patch("orgs.middleware._authenticated_user", return_value=None) as mock_user:
        response = middleware(RequestFactory().get("/api/orgs/acme/"))
        assert response == "ok"
        mock_user.assert_called_once()


def _guc_during(path, *, firebase_user=None, session_user=None):
    seen = {}

    def get_response(request):
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT current_setting('beedero.viewer_id', true), current_setting('beedero.is_staff', true)"
            )
            seen["row"] = cursor.fetchone()
        return "ok"

    request = RequestFactory().post(path)
    if session_user is not None:
        request.user = session_user
    middleware = RLSViewerMiddleware(get_response)
    with patch("orgs.middleware._authenticated_user", return_value=firebase_user):
        assert middleware(request) == "ok"
    return seen["row"]


@pytest.mark.django_db
def test_a_nexus_delete_by_staff_bypasses_row_level_security():
    """The cascade that removes someone's messages runs as the admin. Without
    the staff flag those DELETEs match nothing and the account delete 500s."""
    staff = User.objects.create_user(username="boss", email="boss@beedero.test", password="x", is_staff=True)
    assert _guc_during("/api/nexus/users/1/delete/", firebase_user=staff) == (str(staff.id), "1")


@pytest.mark.django_db
def test_staff_using_the_product_stay_ordinary_viewers():
    staff = User.objects.create_user(username="boss", email="boss@beedero.test", password="x", is_staff=True)
    assert _guc_during("/api/messaging/conversations/", firebase_user=staff) == (str(staff.id), "0")


@pytest.mark.django_db
def test_a_refused_delete_is_json_not_an_html_page():
    def get_response(request):
        raise IntegrityError("accounts_user still referenced")

    request = RequestFactory().post("/api/nexus/users/4/delete/")
    middleware = RLSViewerMiddleware(get_response)
    with patch("orgs.middleware._authenticated_user", return_value=None):
        response = middleware(request)
    assert response.status_code == 500
    assert response["Content-Type"].startswith("application/json")
    assert b"related record" in response.content


@pytest.mark.django_db
def test_django_admin_still_bypasses_with_no_firebase_user():
    staff = User.objects.create_user(username="boss", email="boss@beedero.test", password="x", is_staff=True)
    assert _guc_during("/admin/accounts/user/", session_user=staff) == ("0", "1")


@pytest.mark.django_db
def test_audit_log_failure_does_not_break_profile_read(api, org, outsider_with_grant):
    api.force_authenticate(outsider_with_grant)
    with patch(
        "orgs.serializers.RestrictedAccessLog.objects.bulk_create", side_effect=Exception("boom")
    ):
        res = api.get(f"/api/orgs/{org.slug}/")
    assert res.status_code == 200
    assert res.data["sections"][SectionKind.ABOUT]["secret"] == "shh"


@pytest.mark.django_db
def test_audit_log_written_on_restricted_field_read(api, org, outsider_with_grant):
    from orgs.models import RestrictedAccessLog

    api.force_authenticate(outsider_with_grant)
    res = api.get(f"/api/orgs/{org.slug}/")
    assert res.status_code == 200
    assert RestrictedAccessLog.objects.filter(org=org, viewer=outsider_with_grant, field_key="secret").exists()


@pytest.mark.django_db
def test_audit_log_failure_does_not_break_dataroom_read(api, org):
    org.is_fundraising = True
    org.save()
    section = OrgSection.objects.create(org=org, kind=SectionKind.DATA_ROOM)
    field = OrgField.objects.create(section=section, key="cap_table", value="doc.pdf")

    investor = User.objects.create_user(username="dr_investor", password="x")
    InvestorProfile.objects.create(user=investor, is_verified=True)
    VisibilityGrant.objects.create(
        org=org,
        field=field,
        principal_type=VisibilityGrant.Principal.USER,
        principal_id=str(investor.id),
    )

    api.force_authenticate(investor)
    with patch("orgs.views.RestrictedAccessLog.objects.bulk_create", side_effect=Exception("boom")):
        res = api.get(f"/api/orgs/{org.slug}/dataroom/")
    assert res.status_code == 200
    assert res.data["documents"]["cap_table"] == "doc.pdf"
