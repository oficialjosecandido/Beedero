"""Why each organisation is, or is not, listed in Discover.

`listed_in_discover` (orgs/ladder.py) is a single queryset filter built from
three independent things: the organisation is live, it has a plan, and it is
past rungs 1–4 of the ladder. Those rungs are themselves a dozen conditions —
six profile fields, four "about" keys, a product, a confirmed manager and a
team member who has passed their *own* gate.

When a company is missing from `/startups`, the filter can only answer "not
in". This command answers *which* condition failed, for every organisation at
once, so the fix is a list of fields rather than a hunt.

The verdict for each of the four rungs comes from `gate_missing`, not from a
second copy of the rule: this command may be wrong about its explanation, but
it cannot disagree with the gate itself about pass or fail.

Read-only. Exposed through `internal/run-job` (beedero/views.py) on purpose —
the organisations it has to explain are the production ones, and that endpoint
returns stdout in its response.
"""

from django.core.management.base import BaseCommand
from django.db.models import Exists, OuterRef

from accounts.ladder import is_unlocked
from billing.access import org_billing_state

from orgs.completeness import ABOUT_REQUIRED_KEYS
from orgs.constants import SectionKind
from orgs.ladder import MANAGER_ROLES, gate_missing
from orgs.models import Organization, OrgField, OrgMembership

# The six fields rung 2 asks for, in the order the workspace shows them.
WHO_YOU_ARE_FIELDS = ("name", "logo", "one_liner", "stage", "sector", "geo")

# Label width, so the detail lines form a column.
LABEL = 17


class Command(BaseCommand):
    help = "Reports, per organisation, which Discover requirements are unmet."

    def add_arguments(self, parser):
        parser.add_argument("--kind", choices=[k.value for k in Organization.Kind])
        parser.add_argument("--slug", help="One organisation, by slug — claimed or not.")
        parser.add_argument(
            "--all",
            action="store_true",
            help="Show the detail for listed organisations too, not just the ones that fail.",
        )
        parser.add_argument(
            "--unclaimed",
            action="store_true",
            help="Include organisations with nobody on the team (the imported directory stubs).",
        )

    def handle(self, *args, **options):
        orgs = Organization.objects.all().order_by("name", "slug")
        if options["kind"]:
            orgs = orgs.filter(kind=options["kind"])

        # An imported stub with nobody on it fails for a reason nobody needs a
        # report to work out, and there are hundreds of them
        # (orgs/management/commands/import_linkedin_orgs.py). They would bury
        # the organisations someone is actually trying to get listed, and skew
        # the blocker counts at the end, so they are out unless asked for.
        skipped = 0
        if options["slug"]:
            orgs = orgs.filter(slug=options["slug"])
        elif not options["unclaimed"]:
            claimed = Exists(OrgMembership.objects.filter(org=OuterRef("pk")))
            skipped = orgs.exclude(claimed).count()
            orgs = orgs.filter(claimed)

        orgs = list(orgs)
        if not orgs:
            self.stdout.write("No organisations match.")
            return

        self.stdout.write(f"Discover gate — {len(orgs)} organisation(s)")
        if skipped:
            self.stdout.write(f"({skipped} with nobody on the team left out; --unclaimed includes them.)")

        listed = 0
        blockers: dict[str, int] = {}

        for org in orgs:
            checks = self._checks(org)
            unmet = [name for name, (ok, _) in checks.items() if not ok]
            if not unmet:
                listed += 1
            for name in unmet:
                blockers[name] = blockers.get(name, 0) + 1

            verdict = "LISTED" if not unmet else "not listed"
            self.stdout.write(f"\n{org.slug} ({org.kind}) — {verdict}")
            if unmet or options["all"]:
                for name, (ok, detail) in checks.items():
                    mark = "yes" if ok else "no "
                    line = f"    {name:<{LABEL}}{mark}"
                    self.stdout.write(f"{line}  {detail}" if detail else line)

        self.stdout.write(f"\nListed: {listed} of {len(orgs)}.")
        if blockers:
            order = sorted(blockers.items(), key=lambda pair: (-pair[1], pair[0]))
            summary = ", ".join(f"{name} {count}" for name, count in order)
            self.stdout.write(f"Blockers, most common first: {summary}")

    # ------------------------------------------------------------------
    # One (ok, explanation) pair per requirement, in the order they have to
    # be satisfied: no point listing missing "about" keys to someone whose
    # organisation is still a draft.

    def _checks(self, org) -> dict[str, tuple[bool, str]]:
        missing = set(gate_missing(org))
        return {
            "live": self._live(org),
            "plan": self._plan(org),
            "owner_confirmed": self._owner(org, "owner_confirmed" in missing),
            "who_you_are": self._who_you_are(org, "who_you_are" in missing),
            "what_you_do": self._what_you_do(org, "what_you_do" in missing),
            "face_behind_it": self._face(org, "face_behind_it" in missing),
        }

    def _live(self, org) -> tuple[bool, str]:
        if org.status == Organization.Status.LIVE:
            return True, ""
        # Publishing is a decision, not a side effect of filling in the form
        # (orgs/ladder.py) — so a draft that is otherwise complete is waiting
        # for a person, not for data.
        return False, f"status={org.status}; an owner still has to publish it"

    def _plan(self, org) -> tuple[bool, str]:
        state = org_billing_state(org)
        detail = state["state"]
        if state["until"]:
            detail = f"{detail}, until {state['until'][:10]}"
            if state["days_left"] is not None:
                detail = f"{detail} ({state['days_left']} days left)"
        return bool(state["has_access"]), detail

    def _owner(self, org, failed: bool) -> tuple[bool, str]:
        if not failed:
            return True, ""
        managers = OrgMembership.objects.filter(org=org, role__in=MANAGER_ROLES)
        if not managers.exists():
            return False, "no owner or admin on the team"
        return False, f"{managers.count()} owner/admin, none with a confirmed email address"

    def _who_you_are(self, org, failed: bool) -> tuple[bool, str]:
        if not failed:
            return True, ""
        empty = [field for field in WHO_YOU_ARE_FIELDS if not getattr(org, field, None)]
        if not empty:
            return False, "incomplete"
        return False, "missing: " + ", ".join(empty)

    def _what_you_do(self, org, failed: bool) -> tuple[bool, str]:
        if not failed:
            return True, ""
        present = set(
            OrgField.objects.filter(
                section__org=org,
                section__kind=SectionKind.ABOUT,
                section__archived_at__isnull=True,
            ).values_list("key", flat=True)
        )
        gaps = [f"about.{key}" for key in sorted(ABOUT_REQUIRED_KEYS - present)]
        has_products = OrgField.objects.filter(
            section__org=org,
            section__kind=SectionKind.PRODUCTS,
            section__archived_at__isnull=True,
        ).exists()
        if not has_products:
            gaps.append("at least one product or service")
        return False, "missing: " + ", ".join(gaps)

    def _face(self, org, failed: bool) -> tuple[bool, str]:
        if not failed:
            return True, ""
        # Rung 4 is the one that depends on somebody else's homework: it needs
        # a team member whose own personal profile is past the person's gate
        # (accounts/ladder.py). Nothing faceless gets into Discover.
        members = list(
            OrgMembership.objects.filter(org=org).select_related("user__investorprofile")
        )
        if not members:
            return False, "nobody on the team yet"
        unlocked = sum(
            1
            for membership in members
            if getattr(membership.user, "investorprofile", None)
            and is_unlocked(membership.user.investorprofile)
        )
        return (
            False,
            f"{len(members)} on the team, {unlocked} past their own profile gate "
            "(at least one is needed)",
        )
