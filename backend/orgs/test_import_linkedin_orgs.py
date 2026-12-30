"""Smoke tests for the `import_linkedin_orgs` management command.

The command imports *company-level* data only (no personal fields from
Connections.csv). These tests pin:
  - the end-to-end create path writes an Organization + OrgSection + OrgField
    rows and nothing else (no OrgMembership → still unclaimed),
  - re-running without --update skips existing slugs (idempotent),
  - re-running with --update fills in empty fields but doesn't trample
    anything a human may have edited.
"""

from __future__ import annotations

import json
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import call_command

from orgs.constants import SectionKind
from orgs.models import Organization, OrgField, OrgMembership, OrgSection


def _sample_companies() -> list[dict]:
    return [
        {
            "slug": "coverflex",
            "name": "Coverflex",
            "one_liner": "Benefícios flexíveis para empresas.",
            "kind": "startup",
            "website": "https://coverflex.com",
            "logo": "https://coverflex.com/logo.png",
            "about": "A Coverflex é a solução de benefícios…",
            "signals": {"enrichment": [{"source": "domain_guess", "ok": True}]},
        },
        {
            "slug": "wtvision",
            "name": "wTVision",
            "one_liner": "Soluções para a indústria televisiva.",
            "kind": "company",
            "website": "https://wtvision.com",
            "logo": None,
            "about": None,
            "signals": {"enrichment": [{"source": "domain_guess", "ok": True}]},
        },
        {
            # no website → filtered out by default (--only-with-website)
            "slug": "obscure-co",
            "name": "Obscure Co",
            "one_liner": "",
            "kind": "company",
            "signals": {},
        },
    ]


@pytest.fixture
def companies_json(tmp_path) -> Path:
    path = tmp_path / "companies_enriched.json"
    path.write_text(json.dumps(_sample_companies()), encoding="utf-8")
    return path


@pytest.mark.django_db
def test_import_creates_drafts_without_owner(companies_json):
    out = StringIO()
    call_command("import_linkedin_orgs", "--path", str(companies_json), stdout=out)

    # Only the two with website were imported (filter default on)
    assert Organization.objects.count() == 2
    cf = Organization.objects.get(slug="coverflex")
    assert cf.status == Organization.Status.DRAFT
    assert cf.kind == Organization.Kind.COMPANY  # safe default, not heuristic
    assert cf.one_liner == "Benefícios flexíveis para empresas."
    # Unclaimed — no membership was created
    assert not OrgMembership.objects.filter(org=cf).exists()

    # Sections created by the post_save signal, OrgFields filled by the command
    links = OrgSection.objects.get(org=cf, kind=SectionKind.LINKS)
    about = OrgSection.objects.get(org=cf, kind=SectionKind.ABOUT)
    assert OrgField.objects.get(section=links, key="website").value == {
        "url": "https://coverflex.com"
    }
    assert OrgField.objects.get(section=about, key="logo_url_hint").value == {
        "url": "https://coverflex.com/logo.png"
    }
    provenance = OrgField.objects.get(section=about, key="imported_from").value
    assert provenance["source"] == "linkedin_export"
    assert "domain_guess" in provenance["enrichers"]


@pytest.mark.django_db
def test_rerun_is_idempotent(companies_json):
    out = StringIO()
    call_command("import_linkedin_orgs", "--path", str(companies_json), stdout=out)
    call_command("import_linkedin_orgs", "--path", str(companies_json), stdout=out)
    # No duplicates: same slug returns existing row
    assert Organization.objects.count() == 2


@pytest.mark.django_db
def test_update_fills_empty_but_preserves_human_edits(companies_json):
    # First import
    out = StringIO()
    call_command("import_linkedin_orgs", "--path", str(companies_json), stdout=out)

    # A human edits the one_liner — must survive --update
    cf = Organization.objects.get(slug="coverflex")
    cf.one_liner = "Human-chosen tagline"
    cf.save(update_fields=["one_liner"])

    # And another entry had empty one_liner → will be filled
    wv = Organization.objects.get(slug="wtvision")
    wv.one_liner = ""
    wv.save(update_fields=["one_liner"])

    call_command(
        "import_linkedin_orgs", "--path", str(companies_json),
        "--update", stdout=out,
    )
    cf.refresh_from_db()
    wv.refresh_from_db()
    assert cf.one_liner == "Human-chosen tagline"  # preserved
    assert wv.one_liner == "Soluções para a indústria televisiva."  # filled


@pytest.mark.django_db
def test_dry_run_writes_nothing(companies_json):
    out = StringIO()
    call_command(
        "import_linkedin_orgs", "--path", str(companies_json),
        "--dry-run", stdout=out,
    )
    assert Organization.objects.count() == 0


@pytest.mark.django_db
def test_include_all_pulls_entries_without_website(companies_json):
    out = StringIO()
    call_command(
        "import_linkedin_orgs", "--path", str(companies_json),
        "--include-all", stdout=out,
    )
    assert Organization.objects.count() == 3
    obscure = Organization.objects.get(slug="obscure-co")
    # No website field was set
    links = OrgSection.objects.get(org=obscure, kind=SectionKind.LINKS)
    assert not OrgField.objects.filter(section=links, key="website").exists()
