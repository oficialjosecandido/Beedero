import { notFound, redirect } from "next/navigation";

import { OrgWorkspaceHeader } from "@/components/org-workspace/OrgWorkspaceHeader";
import { parseOrgTab, tabFor } from "@/components/org-workspace/tabs";
import type { SignalItem } from "@/components/org-workspace/OrgOverview";
import { ApiError, apiFetch, safeFetch } from "@/lib/api";
import { confirmationsCount, type OrgLadder } from "@/lib/org-ladder";
import { OrgWorkspace } from "./OrgWorkspace";
import type { BillingNotice } from "@/components/org-workspace/OrgBilling";
import type { OrgBilling } from "@/lib/billing";
import type { PostingStatus } from "@/components/OrgPostComposer";
import { formatDateTime } from "@/lib/format";
import { GEO_OPTIONS, SECTOR_OPTIONS, STAGE_OPTIONS } from "@/lib/org-filters";
import { kindLabel, type OrgKind } from "@/lib/org-kinds";
import type {
  AffiliationSummary,
  JobSummary,
  TeamInviteQuota,
  TeamInviteSummary,
} from "@/lib/types";

type TeamInvites = { items: TeamInviteSummary[]; quota: TeamInviteQuota | null };
const EMPTY_INVITES: TeamInvites = { items: [], quota: null };

type SectionField = {
  id: number;
  key: string;
  value: unknown;
  visibility: string;
  created_at?: string;
};
type Section = { id: number; kind: string; visibility: string; fields: SectionField[] };
type OrgSummary = {
  org: {
    slug: string;
    name: string;
    one_liner: string;
    status: "draft" | "live";
    kind: OrgKind;
    stage: string;
    sector: string;
    geo: string;
    logo: string | null;
    is_fundraising: boolean;
    open_to_loan: boolean;
    is_verified: boolean;
    credibility_level: number;
  };
};
type Stats = { followers_count: number; visitors_count: number };
type Member = {
  id: number;
  email: string;
  full_name: string;
  profile_picture?: string | null;
  role: string;
  title?: string;
};
type Invite = {
  id: number;
  token: string;
  role: string;
  created_at: string;
  revoked_at: string | null;
  uses_count: number;
  is_active: boolean;
};
type Me = {
  email: string;
  memberships?: { org: string; role: string }[];
};
type Onboarding = {
  status: "draft" | "live";
  completeness: number;
  refund_eligible: boolean;
  publish_ready: boolean;
  checklist: { key: string; done: boolean; hint: string; weight: number }[];
  fee: { amount_cents: number; status: string; refund_as_credit: boolean } | null;
  /** The verification ladder; publishing needs its first four rungs. */
  ladder?: OrgLadder;
};
type OrgActivity = {
  id: number;
  kind: string;
  created_at: string;
  value: {
    title?: string;
    body?: string;
    image?: string | null;
    occurred_at?: string;
    ends_at?: string | null;
  };
};
type Vitality = {
  items: { key: string; label: string; done: boolean; hint: string }[];
  done_count: number;
  total_count: number;
  presence: {
    investor_views: number;
    new_followers: number;
    interest: number;
    since_days: number;
    has_signal: boolean;
  };
  badge: {
    level: number;
    visual_status: "verified" | "expiring" | "expired" | "unverified";
    valid_until: string | null;
    days_until_expiry: number | null;
  };
};
type BadgeEmbed = {
  html: string;
  verify_url: string;
  badge_url: string;
  json_url: string;
};
type AttendingEvent = {
  id: number;
  title: string;
  body?: string;
  occurred_at: string;
  ends_at?: string | null;
  host: { type: "org" | "person"; name: string; slug?: string; id?: number };
};
type FundraiseRound = {
  id: number;
  valuation: number | null;
  ask_amount: number | null;
  raised_amount: number | null;
  use_of_funds: string;
  stage: string;
  interest_rate: string | number | null;
  interest_negotiable: boolean;
  is_open: boolean;
  opened_at: string;
  closed_at: string | null;
};

const POSTING_STATUS_FALLBACK = (): PostingStatus => ({
  can_post: true,
  next_slot_at: null,
  allowed_kinds: ["update", "milestone", "event"],
  locked_kinds: [],
  credibility_level: 0,
  freshness: null,
});

const ONBOARDING_FALLBACK = (status: "draft" | "live"): Onboarding => ({
  status,
  completeness: 0,
  refund_eligible: false,
  publish_ready: false,
  checklist: [],
  fee: null,
});

/** `seed` → "Seed"; unknown codes show as they are rather than disappearing. */
function optionLabel(
  options: readonly { value: string; label: string }[],
  value: string
): string {
  if (!value) return "";
  return options.find((option) => option.value === value)?.label ?? value;
}

/** The first non-empty string field of a section — the curated forms store
 *  plain strings, but a free-form field could hold anything. */
function sectionText(section: Section | undefined, key: string): string {
  const value = section?.fields.find((field) => field.key === key)?.value;
  return typeof value === "string" ? value.trim() : "";
}

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Team member",
};

/** The sidebar says "Your role: …" — the title the team gave you reads better
 *  there than the access level, so prefer it when one is set. */
function myRoleLabel(title: string | undefined, role: string) {
  return title?.trim() || ROLE_LABELS[role] || role;
}

/** The soonest event still ahead of us, for the narrative's "Next event" tile.
 *  The clock reading lives here, outside the component body, because reading it
 *  during render is impure. */
function upcomingEvent<T extends { occurred_at: string }>(events: readonly T[]): T | undefined {
  const now = Date.now();
  return [...events]
    .filter((event) => new Date(event.occurred_at).getTime() >= now)
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime())[0];
}

type WorkspacePayload = {
  profile: OrgSummary;
  sections: Section[];
  stats: Stats;
  members: Member[];
  me: Me;
  feed: { items: OrgActivity[] };
  rounds: FundraiseRound[];
  onboarding: Onboarding | null;
  attending_events: AttendingEvent[];
  posting_status: PostingStatus | null;
  billing: OrgBilling | null;
  invites: Invite[];
  badge_embed: BadgeEmbed | null;
  vitality: Vitality | null;
  jobs: { items: JobSummary[] };
  affiliations: { items: AffiliationSummary[] };
  team_invites: TeamInvites;
};

/** One round-trip for the workspace. Falls back to the old fan-out when the
 *  API has not deployed `/workspace/` yet. */
async function loadOrgWorkspace(slug: string): Promise<WorkspacePayload> {
  try {
    return await apiFetch<WorkspacePayload>(`/orgs/${slug}/workspace/`);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 404) throw err;
  }

  const [profile, sections, stats, members, me, feed, rounds, onboarding, attending_events, posting_status, billing] =
    await Promise.all([
      apiFetch(`/orgs/${slug}/`) as Promise<OrgSummary>,
      apiFetch(`/orgs/${slug}/sections/`) as Promise<Section[]>,
      apiFetch(`/orgs/${slug}/stats/`) as Promise<Stats>,
      apiFetch(`/orgs/${slug}/members/`) as Promise<Member[]>,
      apiFetch("/auth/me/") as Promise<Me>,
      apiFetch(`/orgs/${slug}/feed/`) as Promise<{ items: OrgActivity[] }>,
      apiFetch(`/orgs/${slug}/rounds/`) as Promise<FundraiseRound[]>,
      safeFetch(apiFetch(`/orgs/${slug}/onboarding/`) as Promise<Onboarding>, null),
      safeFetch(
        apiFetch<AttendingEvent[]>(`/me/events/attending/?exclude_org=${encodeURIComponent(slug)}`),
        []
      ),
      safeFetch(apiFetch<PostingStatus>(`/orgs/${slug}/posting-status/`), POSTING_STATUS_FALLBACK()),
      safeFetch(apiFetch<OrgBilling>(`/orgs/${slug}/billing/`), null),
    ]);

  const membershipRole = me.memberships?.find((membership) => membership.org === slug)?.role;
  const listedRole = members.find((member) => member.email.toLowerCase() === me.email.toLowerCase())?.role;
  const canManage = (membershipRole ?? listedRole) === "owner" || (membershipRole ?? listedRole) === "admin";
  const [invites, badge_embed, vitality, jobs, affiliations, team_invites] = await Promise.all([
    canManage ? safeFetch(apiFetch(`/orgs/${slug}/invites/`) as Promise<Invite[]>, []) : Promise.resolve([] as Invite[]),
    canManage ? safeFetch(apiFetch(`/orgs/${slug}/badge-embed/`) as Promise<BadgeEmbed>, null) : Promise.resolve(null),
    canManage ? safeFetch(apiFetch(`/orgs/${slug}/vitality/`) as Promise<Vitality>, null) : Promise.resolve(null),
    canManage
      ? safeFetch(apiFetch(`/orgs/${slug}/jobs/`) as Promise<{ items: JobSummary[] }>, { items: [] as JobSummary[] })
      : Promise.resolve({ items: [] as JobSummary[] }),
    canManage
      ? safeFetch(apiFetch(`/orgs/${slug}/affiliations/`) as Promise<{ items: AffiliationSummary[] }>, {
          items: [] as AffiliationSummary[],
        })
      : Promise.resolve({ items: [] as AffiliationSummary[] }),
    canManage
      ? safeFetch(apiFetch(`/orgs/${slug}/team-invites/`) as Promise<TeamInvites>, EMPTY_INVITES)
      : Promise.resolve(EMPTY_INVITES),
  ]);

  return {
    profile,
    sections,
    stats,
    members,
    me,
    feed,
    rounds,
    onboarding,
    attending_events,
    posting_status,
    billing,
    invites,
    badge_embed,
    vitality,
    jobs,
    affiliations,
    team_invites,
  };
}

export default async function DashboardOrgPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    suggested_title?: string;
    suggested_body?: string;
    tab?: string;
    welcome?: string;
    checkout?: string;
    session_id?: string;
  }>;
}) {
  const { slug } = await params;
  const {
    suggested_title: suggestedTitle,
    suggested_body: suggestedBody,
    tab,
    welcome,
    checkout,
    session_id: sessionId,
  } = await searchParams;
  const initialTab = parseOrgTab(tab);

  let profile: OrgSummary;
  let sections: Section[];
  let stats: Stats;
  let members: Member[];
  let me: Me;
  let activities: OrgActivity[];
  let roundHistory: FundraiseRound[];
  let onboarding: Onboarding | null;
  let attendingEvents: AttendingEvent[];
  let postingStatus: PostingStatus;
  let billing: OrgBilling | null;
  let invites: Invite[];
  let badgeEmbed: BadgeEmbed | null;
  let vitality: Vitality | null;
  let jobs: { items: JobSummary[] };
  let affiliations: { items: AffiliationSummary[] };
  let teamInvites: TeamInvites;
  // Back from Stripe Checkout: sync before anything else is read, rather
  // than wait for the webhook, so the plan and the ladder already agree.
  const synced =
    checkout === "success" && sessionId
      ? await safeFetch(
          apiFetch<OrgBilling>(`/orgs/${slug}/billing/sync/`, {
            method: "POST",
            body: { session_id: sessionId },
          }),
          null
        )
      : null;
  try {
    const workspace = await loadOrgWorkspace(slug);
    profile = workspace.profile;
    sections = workspace.sections;
    stats = workspace.stats;
    members = workspace.members;
    me = workspace.me;
    activities = workspace.feed.items;
    roundHistory = workspace.rounds;
    onboarding = workspace.onboarding;
    attendingEvents = workspace.attending_events;
    postingStatus = workspace.posting_status ?? POSTING_STATUS_FALLBACK();
    billing = synced ?? workspace.billing;
    invites = workspace.invites;
    badgeEmbed = workspace.badge_embed;
    vitality = workspace.vitality;
    jobs = workspace.jobs;
    affiliations = workspace.affiliations;
    teamInvites = workspace.team_invites;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 403 || err.status === 404)) notFound();
    if (err instanceof ApiError && err.status === 401) redirect("/login");
    throw err;
  }

  const onboardingData = onboarding ?? ONBOARDING_FALLBACK(profile.org.status);

  const membershipRole = me.memberships?.find((membership) => membership.org === slug)?.role;
  const listedRole = members.find(
    (member) => member.email.toLowerCase() === me.email.toLowerCase()
  )?.role;
  const myRole = membershipRole ?? listedRole ?? "member";
  const canManage = myRole === "owner" || myRole === "admin";

  const postingStatusData = postingStatus;
  const kind: OrgKind = profile.org.kind ?? "company";
  // A startup's co-founder roles live in their own section, not under Jobs.
  const cofounderRoles = jobs.items.filter((job) => job.engagement_type === "cofounder");
  const jobCount = kind === "startup" ? jobs.items.length - cofounderRoles.length : jobs.items.length;

  const createdEvents = activities
    .filter((activity) => activity.kind === "events")
    .map((activity) => ({
      id: activity.id,
      title: activity.value.title ?? "Event",
      occurred_at: activity.value.occurred_at ?? activity.created_at,
      ends_at: activity.value.ends_at,
      body: activity.value.body,
      role: "created" as const,
    }));
  const participatingEvents = attendingEvents.map((event) => ({
    id: event.id,
    title: event.title,
    occurred_at: event.occurred_at,
    ends_at: event.ends_at,
    body: event.body,
    role: "attending" as const,
    host: event.host,
  }));
  const events = [...createdEvents, ...participatingEvents];

  const aboutSection = sections.find((section) => section.kind === "about");
  const productsSection = sections.find((section) => section.kind === "products");

  // One meter for the whole workspace — the nav, the hero and the Overview
  // card all read the verification ladder (orgs/ladder.py).
  const ladder = onboardingData.ladder ?? null;
  const verification = ladder?.percent ?? 0;
  const confirmations = confirmationsCount(ladder);

  const signals: SignalItem[] = activities.slice(0, 5).map((activity) => ({
    id: activity.id,
    kind: activity.kind,
    title: activity.value.title ?? "Update",
    detail: activity.value.body ?? "",
    at: activity.value.occurred_at ?? activity.created_at,
  }));

  const nextEvent = upcomingEvent(events);

  const billingNotice: BillingNotice =
    checkout === "success"
      ? "checkout_success"
      : checkout === "cancelled"
        ? "checkout_cancelled"
        : welcome
          ? "welcome"
          : null;

  const capitalRaised = roundHistory.reduce(
    (total, round) => total + (round.raised_amount ?? 0),
    0
  );

  const myMembership = members.find(
    (member) => member.email.toLowerCase() === me.email.toLowerCase()
  );
  const myName = myMembership?.full_name ?? me.email;

  return (
    <main className="min-h-screen bg-org-ground text-org-ink">
      <OrgWorkspaceHeader personName={myName} personPicture={myMembership?.profile_picture} />

      <OrgWorkspace
        initialTab={suggestedTitle ? "activity" : tabFor(kind, initialTab ?? "overview")}
        identity={{
          name: profile.org.name,
          logo: profile.org.logo,
          slug,
          kind,
          isVerified: profile.org.is_verified,
          myRole: myRoleLabel(myMembership?.title, myRole),
          verification,
          confirmations,
          listed: ladder?.listed ?? false,
        }}
        hero={{
          name: profile.org.name,
          logo: profile.org.logo,
          oneLiner: profile.org.one_liner,
          slug,
          isVerified: profile.org.is_verified,
          isDraft: profile.org.status === "draft",
          isFundraising: profile.org.is_fundraising,
          openToLoan: profile.org.open_to_loan,
          meta: [
            kindLabel(kind),
            optionLabel(GEO_OPTIONS, profile.org.geo),
            [optionLabel(SECTOR_OPTIONS, profile.org.sector), optionLabel(STAGE_OPTIONS, profile.org.stage)]
              .filter(Boolean)
              .join(" · "),
          ].filter(Boolean),
          teamCount: members.length,
          capitalRaised: capitalRaised > 0 ? capitalRaised : null,
          verification,
          confirmations,
        }}
        narrative={{
          mission: sectionText(aboutSection, "mission"),
          summary: sectionText(aboutSection, "summary"),
          focus: sectionText(productsSection, "overview"),
          nextEvent: nextEvent
            ? { title: nextEvent.title, at: formatDateTime(nextEvent.occurred_at) }
            : null,
        }}
        ladder={ladder}
        billing={billing}
        billingNotice={billingNotice}
        signals={signals}
        counts={{
          team: members.length,
          updates: activities.length,
          events: events.length,
          jobs: jobCount,
          cofounders: kind === "startup" ? cofounderRoles.length : 0,
        }}
        tabs={{
          slug,
          org: profile.org,
          sections,
          activities,
          events,
          isFundraising: profile.org.is_fundraising,
          openToLoan: profile.org.open_to_loan,
          roundHistory,
          postingStatus: postingStatusData,
          stats,
          members,
          invites,
          canManage,
          // Deleting the organisation is the owner's alone, not an admin's.
          isOwner: myRole === "owner",
          onboarding: onboardingData,
          badgeEmbed,
          vitality,
          jobs: jobs.items,
          affiliations: affiliations.items,
          teamInvites: teamInvites.items,
          inviteQuota: teamInvites.quota,
          billing,
          suggestedTitle,
          suggestedBody,
        }}
      />
    </main>
  );
}
