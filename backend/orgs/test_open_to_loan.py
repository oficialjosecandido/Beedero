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


LOAN = {
    "stage": "loan",
    "ask_amount": 250000,
    "interest_rate": "7.50",
    "interest_negotiable": True,
}


@pytest.mark.django_db
def test_owner_can_open_and_close_a_loan_round(api, org, owner):
    api.force_authenticate(owner)

    res = api.post(f"/api/orgs/{org.slug}/rounds/", LOAN, format="json")
    assert res.status_code == 201
    assert res.data["stage"] == "loan"
    assert res.data["ask_amount"] == 250000
    assert str(res.data["interest_rate"]) == "7.50"
    assert res.data["interest_negotiable"] is True
    assert res.data["valuation"] is None

    org.refresh_from_db()
    assert org.open_to_loan is True
    assert org.is_fundraising is False

    close = api.post(f"/api/orgs/{org.slug}/rounds/close/", {"raised_amount": 200000}, format="json")
    assert close.status_code == 204
    org.refresh_from_db()
    assert org.open_to_loan is False
    assert org.is_fundraising is False
    closed = FundraiseRound.objects.get(org=org)
    assert closed.raised_amount == 200000
    assert closed.interest_negotiable is True


@pytest.mark.django_db
def test_a_loan_needs_an_ask_and_an_interest_rate(api, org, owner):
    api.force_authenticate(owner)

    missing_ask = api.post(
        f"/api/orgs/{org.slug}/rounds/",
        {"stage": "loan", "interest_rate": "7.50", "interest_negotiable": False},
        format="json",
    )
    assert missing_ask.status_code == 400
    assert "ask_amount" in missing_ask.json()

    missing_rate = api.post(
        f"/api/orgs/{org.slug}/rounds/",
        {"stage": "loan", "ask_amount": 100000, "interest_negotiable": False},
        format="json",
    )
    assert missing_rate.status_code == 400
    assert "interest_rate" in missing_rate.json()

    org.refresh_from_db()
    assert org.open_to_loan is False
    assert FundraiseRound.objects.filter(org=org).count() == 0


@pytest.mark.django_db
def test_plain_member_cannot_open_a_loan_round(api, org, member):
    api.force_authenticate(member)
    res = api.post(f"/api/orgs/{org.slug}/rounds/", LOAN, format="json")
    assert res.status_code == 403


@pytest.mark.django_db
def test_an_equity_round_is_not_a_loan(api, org, owner):
    api.force_authenticate(owner)
    res = api.post(f"/api/orgs/{org.slug}/rounds/", {"stage": "seed", "ask_amount": 100}, format="json")
    assert res.status_code == 201
    org.refresh_from_db()
    assert org.is_fundraising is True
    assert org.open_to_loan is False

    api.post(f"/api/orgs/{org.slug}/rounds/close/", {"raised_amount": 90}, format="json")
    org.refresh_from_db()
    assert org.is_fundraising is False
    assert org.open_to_loan is False


@pytest.mark.django_db
def test_public_profile_shows_the_loan_signal(api, org, owner):
    api.force_authenticate(owner)
    api.post(f"/api/orgs/{org.slug}/rounds/", LOAN, format="json")

    res = api.get(f"/api/public/orgs/{org.slug}/")
    assert res.status_code == 200
    assert res.json()["org"]["open_to_loan"] is True
    assert res.json()["org"]["is_fundraising"] is False
    assert "interest_rate" not in res.json()["org"]
    assert "ask_amount" not in res.json()["org"]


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


@pytest.mark.django_db
def test_a_startup_can_open_a_loan_round(api, owner):
    from billing.testing import grant_plan

    org = Organization.objects.create(
        slug="nova", name="Nova", kind=Organization.Kind.STARTUP, status=Organization.Status.LIVE
    )
    grant_plan(org)
    OrgMembership.objects.create(org=org, user=owner, role=OrgMembership.Role.OWNER)
    api.force_authenticate(owner)

    seed = api.post(f"/api/orgs/{org.slug}/rounds/", {"stage": "seed", "ask_amount": 100}, format="json")
    assert seed.status_code == 400

    res = api.post(f"/api/orgs/{org.slug}/rounds/", LOAN, format="json")
    assert res.status_code == 201
    org.refresh_from_db()
    assert org.open_to_loan is True
    assert org.is_fundraising is False
