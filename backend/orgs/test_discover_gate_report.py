"""`discover_gate_report` — the command that says why an organisation is not
listed in Discover. The point of it is the detail, so that is what is tested:
a verdict of "not listed" is already available from `listed_in_discover`."""

from io import StringIO

import pytest
from django.core.management import call_command

from accounts.models import User
from accounts.testing import unlock
from orgs.models import OrgMembership, Organization
from orgs.testing import unlock_org


def run(**options) -> str:
    out = StringIO()
    call_command("discover_gate_report", stdout=out, **options)
    return out.getvalue()


def live(slug="acme", **fields) -> Organization:
    return Organization.objects.create(
        slug=slug, name=fields.pop("name", slug.title()), status=Organization.Status.LIVE, **fields
    )


@pytest.mark.django_db
def test_a_listed_org_is_reported_without_a_list_of_faults():
    unlock_org(live())

    report = run()

    assert "acme (company) — LISTED" in report
    assert "Listed: 1 of 1." in report
    assert "Blockers" not in report
    # No detail lines for an organisation that is fine.
    assert "who_you_are" not in report


@pytest.mark.django_db
def test_every_unmet_requirement_is_named():
    # A bare draft: no plan, no team, no fields, nothing. `unclaimed` because
    # an organisation nobody is on is left out of the default report.
    Organization.objects.create(slug="acme", name="Acme")

    report = run(unclaimed=True)

    assert "acme (company) — not listed" in report
    assert "status=draft" in report
    assert "needs_plan" in report
    assert "no owner or admin on the team" in report
    assert "missing: logo, one_liner, stage, sector, geo" in report
    assert "about.mission" in report and "at least one product or service" in report
    assert "nobody on the team yet" in report
    assert "Listed: 0 of 1." in report


@pytest.mark.django_db
def test_the_one_missing_field_is_the_only_one_named():
    org = unlock_org(live())
    org.logo = ""
    org.save(update_fields=["logo"])

    report = run()

    assert "missing: logo" in report
    assert "one_liner" not in report
    # The rungs that still pass say so rather than going quiet.
    assert "what_you_do      yes" in report


@pytest.mark.django_db
def test_a_team_with_no_finished_profile_is_counted_not_just_denied():
    org = unlock_org(live())
    # Rung 4 wants a team member past their *own* gate. Remove the one that
    # unlock_org provided and leave two people who have not finished theirs.
    OrgMembership.objects.all().delete()
    for name in ("rita", "tomas"):
        user = User.objects.create_user(username=name, email=f"{name}@example.com", password="x")
        OrgMembership.objects.create(org=org, user=user, role=OrgMembership.Role.OWNER)

    report = run()

    assert "2 on the team, 0 past their own profile gate" in report


@pytest.mark.django_db
def test_the_summary_counts_organisations_by_blocker():
    unlock_org(live("one"))
    unlock_org(live("two"), with_plan=False)
    Organization.objects.create(slug="three", name="Three")

    report = run(unclaimed=True)

    assert "Listed: 1 of 3." in report
    # `plan` is the only one failing twice ("two" lost its plan, "three" never
    # had one), so it leads; the rest come from the bare draft, counted once
    # each and ordered alphabetically behind it.
    assert (
        "Blockers, most common first: plan 2, face_behind_it 1, live 1, "
        "owner_confirmed 1, what_you_do 1, who_you_are 1" in report
    )


@pytest.mark.django_db
def test_imported_stubs_are_left_out_of_the_default_report():
    unlock_org(live("real"))
    Organization.objects.create(slug="stub", name="Stub")

    report = run()
    assert "stub" not in report
    assert "1 with nobody on the team left out" in report
    # The counts are about the organisations someone is working on, not the
    # directory: a stub would otherwise be the loudest blocker in the list.
    assert "Listed: 1 of 1." in report

    # Named explicitly, it is still reported.
    assert "stub (company) — not listed" in run(slug="stub")


@pytest.mark.django_db
def test_kind_and_slug_narrow_the_report():
    unlock_org(live("startup-co", kind=Organization.Kind.STARTUP))
    unlock_org(live("company-co", kind=Organization.Kind.COMPANY))

    startups = run(kind="startup")
    assert "startup-co" in startups and "company-co" not in startups
    assert "Listed: 1 of 1." in startups

    one = run(slug="company-co")
    assert "company-co" in one and "startup-co" not in one


@pytest.mark.django_db
def test_all_shows_the_detail_for_a_listed_org_too():
    unlock_org(live())

    assert "who_you_are      yes" in run(all=True)


@pytest.mark.django_db
def test_a_person_past_their_own_gate_satisfies_rung_four():
    founder = User.objects.create_user(username="rita", email="rita@example.com", password="x")
    unlock(founder)
    org = live()
    OrgMembership.objects.create(org=org, user=founder, role=OrgMembership.Role.OWNER)
    unlock_org(org, person=founder)

    assert "acme (company) — LISTED" in run()
