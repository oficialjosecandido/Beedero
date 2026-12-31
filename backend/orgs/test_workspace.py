import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from orgs.models import Organization, OrgMembership


@pytest.fixture
def api():
    return APIClient()


def make_user(username: str) -> User:
    user = User.objects.create_user(username=username, email=f"{username}@example.com", password="x")
    user.email_verified_at = timezone.now()
    user.save(update_fields=["email_verified_at"])
    return user


def make_org(owner: User, slug: str = "acme") -> Organization:
    org = Organization.objects.create(slug=slug, name="Acme")
    OrgMembership.objects.create(org=org, user=owner, role=OrgMembership.Role.OWNER)
    return org


@pytest.mark.django_db
def test_workspace_returns_the_dashboard_payload(api):
    owner = make_user("ana")
    make_org(owner)
    api.force_authenticate(owner)

    response = api.get("/api/orgs/acme/workspace/")
    assert response.status_code == 200
    body = response.json()
    assert body["profile"]["org"]["slug"] == "acme"
    assert body["me"]["email"] == owner.email
    assert isinstance(body["sections"], list)
    assert isinstance(body["members"], list)
    assert "items" in body["feed"]
    assert isinstance(body["rounds"], list)
    assert body["onboarding"]["ladder"]["rungs"]
    assert isinstance(body["jobs"]["items"], list)
    assert isinstance(body["invites"], list)


@pytest.mark.django_db
def test_workspace_hides_admin_lists_from_members(api):
    owner = make_user("ana")
    member = make_user("rui")
    org = make_org(owner)
    OrgMembership.objects.create(org=org, user=member, role=OrgMembership.Role.MEMBER)
    api.force_authenticate(member)

    body = api.get("/api/orgs/acme/workspace/").json()
    assert body["jobs"] == {"items": []}
    assert body["invites"] == []
    assert body["vitality"] is None


@pytest.mark.django_db
def test_workspace_is_closed_to_strangers(api):
    owner = make_user("ana")
    stranger = make_user("rui")
    make_org(owner)
    api.force_authenticate(stranger)

    assert api.get("/api/orgs/acme/workspace/").status_code == 403


@pytest.mark.django_db
def test_profile_page_returns_the_profile_payload(api):
    user = make_user("ana")
    api.force_authenticate(user)

    response = api.get("/api/me/profile-page/")
    assert response.status_code == 200
    body = response.json()
    assert body["me"]["email"] == user.email
    assert isinstance(body["orgs"], list)
    assert isinstance(body["experiences"], list)
    assert "items" in body["affiliations"]
