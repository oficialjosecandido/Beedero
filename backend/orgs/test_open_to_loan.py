import pytest
from rest_framework.test import APIClient

from accounts.models import User
from orgs.models import FundraiseRound, OrgMembership, Organization
from orgs.testing import unlock_org


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def org(db):
    from billing.testing import grant_plan

    org = Organization.objects.create(slug="acme", name="Acme", status=Organization.Status.LIVE)
    grant_plan(org)
    return org


@pytest.fixture
def owner(db, org):
    user = User.objects.create_user(username="owner", password="x")
    OrgMembership.objects.create(org=org, user=user, role=OrgMembership.Role.OWNER)
    return user


@pytest.fixture
def member(db, org):
    user = User.objects.create_user(username="member", password="x")
    OrgMembership.objects.create(org=org, user=user, role=OrgMembership.Role.MEMBER)
    return user


@pytest.mark.django_db
def test_owner_can_turn_the_loan_signal_on_and_off(api, org, owner):
    api.force_authenticate(owner)

    res = api.patch(f"/api/orgs/{org.slug}/loan/", {"open_to_loan": True}, format="json")
    assert res.status_code == 200
    assert res.data["open_to_loan"] is True
    org.refresh_from_db()
    assert org.open_to_loan is True
    assert org.is_fundraising is False
    assert FundraiseRound.objects.filter(org=org).count() == 0

    res = api.patch(f"/api/orgs/{org.slug}/loan/", {"open_to_loan": False}, format="json")
    assert res.status_code == 200
    org.refresh_from_db()
    assert org.open_to_loan is False


@pytest.mark.django_db
def test_loan_signal_rejects_anything_but_a_boolean(api, org, owner):
    api.force_authenticate(owner)
    res = api.patch(f"/api/orgs/{org.slug}/loan/", {"open_to_loan": "yes"}, format="json")
    assert res.status_code == 400
    org.refresh_from_db()
    assert org.open_to_loan is False


@pytest.mark.django_db
def test_plain_member_cannot_change_the_loan_signal(api, org, member):
    api.force_authenticate(member)
    res = api.patch(f"/api/orgs/{org.slug}/loan/", {"open_to_loan": True}, format="json")
    assert res.status_code == 403


@pytest.mark.django_db
def test_loan_signal_is_independent_of_an_open_round(api, org, owner):
    api.force_authenticate(owner)
    api.post(f"/api/orgs/{org.slug}/rounds/", {"stage": "seed", "ask_amount": 100}, format="json")
    api.patch(f"/api/orgs/{org.slug}/loan/", {"open_to_loan": True}, format="json")

    org.refresh_from_db()
    assert org.is_fundraising is True
    assert org.open_to_loan is True

    api.post(f"/api/orgs/{org.slug}/rounds/close/", {"raised_amount": 90}, format="json")
    org.refresh_from_db()
    assert org.is_fundraising is False
    assert org.open_to_loan is True


@pytest.mark.django_db
def test_public_profile_shows_the_loan_signal(api, org):
    org.open_to_loan = True
    org.save(update_fields=["open_to_loan"])

    res = api.get(f"/api/public/orgs/{org.slug}/")
    assert res.status_code == 200
    assert res.json()["org"]["open_to_loan"] is True
    assert res.json()["org"]["is_fundraising"] is False


@pytest.mark.django_db
def test_discovery_filters_orgs_open_to_a_loan(api, owner):
    viewer = User.objects.create_user(username="viewer", email="viewer@example.com", password="x")
    loan = unlock_org(
        Organization.objects.create(
            slug="loan-co", name="Loan Co", status=Organization.Status.LIVE, open_to_loan=True
        )
    )
    unlock_org(
        Organization.objects.create(slug="quiet-co", name="Quiet Co", status=Organization.Status.LIVE)
    )

    api.force_authenticate(viewer)
    res = api.get("/api/discovery/?loan=true")
    assert res.status_code == 200
    assert [item["slug"] for item in res.data["items"]] == [loan.slug]
    assert res.data["items"][0]["open_to_loan"] is True
