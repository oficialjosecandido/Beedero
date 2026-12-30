"""Import companies extracted from LinkedIn into the Beedero database.

Reads the `companies_enriched.json` produced by
`linkedin-scrape/enrich_companies.py` and creates one `Organization` per
company, in DRAFT status, with no `OrgMembership` — they are deliberately
"unclaimed" until an admin transfers ownership or a future claim flow is
built.

Privacy policy (see `accounts/linkedin_import.py`): only *company-level*
fields are imported — name, slug, one_liner, website, logo. No personal
data from `Connections.csv` touches the database, by policy. The team list
in the JSON (built from the user's LinkedIn connections) is deliberately
dropped on import.

The command is idempotent: an existing Organization with the same slug is
skipped by default (`--update` to re-apply changes). Each organisation is
saved in its own savepoint so one bad row never undoes the whole batch.

Usage:
    python manage.py import_linkedin_orgs \\
        --path /path/to/linkedin-scrape/out/companies_enriched.json

    python manage.py import_linkedin_orgs --path ... --dry-run
    python manage.py import_linkedin_orgs --path ... --only-with-website
    python manage.py import_linkedin_orgs --path ... --limit 50
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction

from orgs.constants import SectionKind
from orgs.models import Organization, OrgField, OrgSection


# ------------------------------------------------------------------- #
# Helpers                                                               #
# ------------------------------------------------------------------- #

def _pick_field(entry: dict, *keys) -> str | None:
    for k in keys:
        v = entry.get(k)
        if v:
            return v
    return None


def _ensure_section(org: Organization, kind: str) -> OrgSection:
    """ALWAYS_ON sections are created by `orgs/signals.py` on post_save,
    so under normal conditions the row already exists. We fetch it to attach
    fields; if a historic row is missing we create it on the fly."""
    section, _ = OrgSection.objects.get_or_create(org=org, kind=kind)
    return section


def _set_field(section: OrgSection, key: str, value) -> None:
    """Idempotent upsert of an `OrgField` by (section, key)."""
    OrgField.objects.update_or_create(
        section=section, key=key, defaults={"value": value}
    )


# ------------------------------------------------------------------- #
# The command                                                           #
# ------------------------------------------------------------------- #

class Command(BaseCommand):
    help = (
        "Import companies extracted from LinkedIn (see "
        "`linkedin-scrape/enrich_companies.py`) as draft Organizations."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--path", required=True,
            help="Path to `companies_enriched.json`.",
        )
        parser.add_argument(
            "--only-with-website", action="store_true", default=True,
            help="Skip entries without a website (default: on — keeps quality).",
        )
        parser.add_argument(
            "--include-all", action="store_true",
            help="Opposite of --only-with-website: import even entries with "
                 "only a name (no website, no one_liner).",
        )
        parser.add_argument(
            "--limit", type=int, default=0,
            help="Only import the first N entries (0 = all).",
        )
        parser.add_argument(
            "--update", action="store_true",
            help="If an Organization with the same slug exists, update its "
                 "one_liner/fields instead of skipping it.",
        )
        parser.add_argument(
            "--dry-run", action="store_true",
            help="Show what would happen; write nothing.",
        )

    def handle(self, *args, **opts):
        path = Path(opts["path"]).expanduser().resolve()
        if not path.exists():
            raise CommandError(f"{path} does not exist")

        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            raise CommandError(f"{path} is not valid JSON: {e}")
        if not isinstance(data, list):
            raise CommandError(f"Expected a JSON list, got {type(data).__name__}")

        # Filtering
        if not opts["include_all"] and opts["only_with_website"]:
            data = [d for d in data if d.get("website")]
        if opts["limit"] > 0:
            data = data[: opts["limit"]]

        self.stdout.write(
            f"[info] {len(data)} companies ready to import "
            f"(dry_run={opts['dry_run']}, update={opts['update']})"
        )

        created = updated = skipped = failed = 0
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

        for entry in data:
            slug = (entry.get("slug") or "").strip().lower()
            name = (entry.get("name") or "").strip()
            if not slug or not name:
                skipped += 1
                self.stdout.write(self.style.WARNING(
                    f"  skip (missing slug/name): {entry!r:80}"
                ))
                continue

            try:
                with transaction.atomic():
                    org = Organization.objects.filter(slug=slug).first()
                    if org and not opts["update"]:
                        skipped += 1
                        self.stdout.write(f"  skip (exists): {slug}")
                        continue

                    if opts["dry_run"]:
                        self.stdout.write(
                            f"  [dry] would {'update' if org else 'create'}: "
                            f"{slug}  —  {name}"
                        )
                        if org:
                            updated += 1
                        else:
                            created += 1
                        continue

                    if org is None:
                        # The `kind` field of Organization has only 'startup'
                        # | 'company'. The JSON's `kind` was heuristic (if any
                        # contact had 'founder/CEO' in title). We default to
                        # COMPANY — the safer choice; an owner who claims later
                        # can switch via `orgs.kinds.change_kind()`.
                        org = Organization.objects.create(
                            slug=slug,
                            name=name[:200],
                            one_liner=(entry.get("one_liner") or "")[:140],
                            status=Organization.Status.DRAFT,
                            kind=Organization.Kind.COMPANY,
                        )
                        created += 1
                        self.stdout.write(self.style.SUCCESS(
                            f"  created: {slug}"
                        ))
                    else:
                        # Only touch empty fields on update — don't trample
                        # anything a human later edited.
                        dirty = False
                        if not org.one_liner and entry.get("one_liner"):
                            org.one_liner = entry["one_liner"][:140]
                            dirty = True
                        if dirty:
                            org.save(update_fields=["one_liner"])
                        updated += 1
                        self.stdout.write(f"  updated: {slug}")

                    # Links section: website, LinkedIn company URL (hint only)
                    links = _ensure_section(org, SectionKind.LINKS)
                    website = _pick_field(entry, "website")
                    if website:
                        _set_field(links, "website", {"url": website})

                    # About section: one_liner is on the model; here we only
                    # stash the `about` text if different, plus a hint for the
                    # logo URL and a provenance record for admins.
                    about = _ensure_section(org, SectionKind.ABOUT)
                    about_text = entry.get("about")
                    if about_text:
                        _set_field(about, "description", {
                            "text": about_text[:2000],
                            "lang": None,
                        })
                    logo_url = entry.get("logo")
                    if logo_url:
                        # Hint only: we don't download here. A follow-up job
                        # can turn this into the Organization.logo ImageField
                        # after a human picks what's worth importing.
                        _set_field(about, "logo_url_hint", {"url": logo_url})

                    # Provenance — never public, kept for admin diagnosis.
                    _set_field(about, "imported_from", {
                        "source": "linkedin_export",
                        "imported_at": now_iso,
                        "enrichers": [
                            e.get("source") for e in
                            entry.get("signals", {}).get("enrichment", [])
                            if e.get("ok")
                        ],
                    })
            except IntegrityError as e:
                failed += 1
                self.stdout.write(self.style.ERROR(
                    f"  FAILED (db error): {slug}: {e}"
                ))
            except Exception as e:  # noqa: BLE001
                failed += 1
                self.stdout.write(self.style.ERROR(
                    f"  FAILED: {slug}: {type(e).__name__}: {e}"
                ))

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS(
            f"Done. created={created}, updated={updated}, "
            f"skipped={skipped}, failed={failed}"
        ))
