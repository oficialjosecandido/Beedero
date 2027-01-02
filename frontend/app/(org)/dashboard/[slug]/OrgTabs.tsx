"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import {
  closeRoundAction,
  createInviteAction,
  deleteActivityAction,
  deleteFieldAction,
  openRoundAction,
  removeMemberAction,
  revokeInviteAction,
  updateMemberTitleAction,
  updateOrgProfileAction,
  upsertFieldAction,
} from "@/app/(app)/dashboard/actions";
import { confirmMembershipDetailsAction } from "@/app/(app)/dashboard/membership-actions";
import { confirmMembershipSkillAction } from "@/app/(app)/dashboard/membership-skills-actions";
import { BadgeEmbedPanel, PresenceSignalsPanel } from "@/components/BadgePanels";
import { OrgPostComposer, type PostingStatus } from "@/components/OrgPostComposer";
import type { CalendarEvent, EventRoleFilter } from "@/components/EventsCalendar";
import { CompanyRegistryCard } from "@/components/org-workspace/CompanyRegistryCard";
import { DeleteOrgSection } from "@/components/org-workspace/DeleteOrgSection";
import { OrgBillingPanel } from "@/components/org-workspace/OrgBilling";
import type { OrgTabId } from "@/components/org-workspace/tabs";
import { OrgLogoForm } from "./OrgLogoForm";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { formatAtHandle } from "@/lib/handles";
import type { OrgBilling } from "@/lib/billing";
import type { OrgLadder } from "@/lib/org-ladder";
import { ROUND_STAGES, type OrgKind } from "@/lib/org-kinds";
import { SITE_URL } from "@/lib/site-metadata";
import type {
  AffiliationSummary,
  JobSummary,
  TeamInviteQuota,
  TeamInviteSummary,
} from "@/lib/types";
import { SECTION_LABELS } from "@/lib/types";
import { useActionToast } from "@/lib/use-action-toast";

type SectionField = {
  id: number;
  key: string;
  value: unknown;
  visibility: string;
  created_at?: string;
};
type Section = { id: number; kind: string; visibility: string; fields: SectionField[] };
type OrgBasics = {
  slug: string;
  name: string;
  kind: OrgKind;
  one_liner: string;
  stage: string;
  sector: string;
  geo: string;
  logo: string | null;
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
type Stats = {
  followers_count: number;
  visitors_count: number;
  range_days?: number;
  new_followers?: number;
  profile_views?: number;
};
type MembershipSkill = { id: number; skill: string; status: string; confirmed_at?: string | null };
type Member = {
  id: number;
  email: string;
  full_name: string;
  profile_picture?: string | null;
  handle?: string | null;
  role: string;
  title?: string;
  details_status?: "confirmed" | "pending";
  skills?: MembershipSkill[];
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
type Onboarding = {
  status: "draft" | "live";
  completeness: number;
  refund_eligible: boolean;
  publish_ready: boolean;
  checklist: { key: string; done: boolean; hint: string; weight: number }[];
  fee: { amount_cents: number; status: string; refund_as_credit: boolean } | null;
  ladder?: OrgLadder;
};
type PostValue = {
  title?: string;
  body?: string;
  occurred_at?: string;
  ends_at?: string | null;
  image?: string | null;
};
type OrgActivity = {
  id: number;
  kind: string;
  created_at: string;
  value: PostValue;
};
type VitalityInfo = {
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
type BadgeEmbedInfo = {
  html: string;
  verify_url: string;
  badge_url: string;
  json_url: string;
};

// The workspace opens on Overview and switches tabs in client state, so every
// panel used to be in the same chunk. These three are the heavy ones — the
// calendar, the affiliations table and the jobs board, ~56 KB of source
// between them — and each loads only once its own tab is opened. They still
// render on the server for a `?tab=` deep link.
const EventsCalendar = dynamic(() =>
  import("@/components/EventsCalendar").then((mod) => mod.EventsCalendar)
);
const AffiliationsTab = dynamic(() =>
  import("@/components/affiliations/AffiliationsTab").then((mod) => mod.AffiliationsTab)
);
const JobsTab = dynamic(() => import("@/components/jobs/JobsTab").then((mod) => mod.JobsTab));
const CofoundersTab = dynamic(() =>
  import("@/components/org-workspace/CofoundersTab").then((mod) => mod.CofoundersTab)
);

const FUNDRAISE_KINDS = ["valuation", "ask", "use_of_funds", "financials", "dataroom", "cap_table"];
const ROLE_OPTIONS = ["owner", "admin", "member"];

function membershipAccessLabel(role: string) {
  if (role === "owner") return "Owner access";
  if (role === "admin") return "Admin access";
  return "Member access";
}

import { GEO_FIELD_HELP, GEO_FIELD_LABEL, GEO_OPTIONS, SECTOR_OPTIONS, STAGE_OPTIONS } from "@/lib/org-filters";

const CURATED_LINKS: { key: string; label: string; placeholder: string }[] = [
  { key: "website", label: "Website", placeholder: "https://yourcompany.com" },
  { key: "twitter", label: "Twitter / X", placeholder: "https://x.com/yourhandle" },
  { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/company/..." },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/..." },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/..." },
];

const ABOUT_FIELDS = [
  {
    key: "summary",
    label: "About",
    placeholder: "Explain what the organization does in simple language.",
    rows: 5,
  },
  {
    key: "mission",
    label: "Mission",
    placeholder: "What problem are you here to solve?",
  },
  {
    key: "vision",
    label: "Vision",
    placeholder: "What future do you want to create?",
  },
  {
    key: "values",
    label: "Values",
    placeholder: "What principles guide the team?",
  },
] as const;

const PRODUCTS_FIELDS = [
  {
    key: "overview",
    label: "Products & services",
    placeholder: "What do you sell or offer? List your main products or services.",
    rows: 4,
  },
] as const;

const MARKET_THESIS_FIELDS = [
  {
    key: "problem",
    label: "Problem",
    placeholder: "What pain point are you solving?",
    rows: 3,
  },
  {
    key: "market",
    label: "Market",
    placeholder: "Who is the target market, how big is the opportunity, and where you operate or sell?",
    rows: 3,
  },
  {
    key: "why_now",
    label: "Why now",
    placeholder: "What makes this the right moment?",
    rows: 3,
  },
] as const;

function SectionFieldRow({ slug, kind, field }: { slug: string; kind: string; field: SectionField }) {
  const [saveError, saveAction, savePending] = useActionState(upsertFieldAction, null);
  const [deleteError, deleteAction, deletePending] = useActionState(deleteFieldAction, null);
  useActionToast(saveError, savePending, { successMessage: "Saved." });
  useActionToast(deleteError, deletePending, { successMessage: "Removed." });

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-28 shrink-0 truncate text-white/55">{field.key}</span>
      <form action={saveAction} className="flex flex-1 items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="key" value={field.key} />
        <input
          name="value"
          defaultValue={typeof field.value === "string" ? field.value : JSON.stringify(field.value)}
          className="flex-1 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        />
        <select
          name="visibility"
          defaultValue={field.visibility}
          className="rounded-lg border border-beedero-border bg-black px-2 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        >
          <option value="public">public</option>
          <option value="restricted">restricted</option>
          <option value="private">private</option>
        </select>
        <button
          disabled={savePending}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black disabled:opacity-50"
        >
          {savePending ? "Saving..." : "Save"}
        </button>
      </form>
      <form action={deleteAction}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="key" value={field.key} />
        <button
          disabled={deletePending}
          className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface disabled:opacity-50"
        >
          {deletePending ? "Removing..." : "Delete"}
        </button>
      </form>
    </div>
  );
}

function SectionAddFieldForm({ slug, kind }: { slug: string; kind: string }) {
  const [error, formAction, pending] = useActionState(upsertFieldAction, null);
  useActionToast(error, pending, { successMessage: "Added." });

  return (
    <form
      action={formAction}
      className="flex items-center gap-2 border-t border-dashed border-beedero-border pt-3"
    >
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value={kind} />
      <input
        name="key"
        placeholder="new key"
        required
        className="w-28 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
      />
      <input
        name="value"
        placeholder="value"
        required
        className="flex-1 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
      />
      <select name="visibility" className="rounded-lg border border-beedero-border bg-black px-2 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60">
        <option value="">(inherits)</option>
        <option value="public">public</option>
        <option value="restricted">restricted</option>
        <option value="private">private</option>
      </select>
      <button
        disabled={pending}
        className="rounded-lg bg-beedero-yellow px-3 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white disabled:opacity-50"
      >
        {pending ? "Adding..." : "Add"}
      </button>
    </form>
  );
}

function SectionCard({
  slug,
  section,
  editable = true,
}: {
  slug: string;
  section: Section;
  editable?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-extrabold text-beedero-white">{SECTION_LABELS[section.kind] ?? section.kind}</h3>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/55">
          {section.visibility}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {section.fields.length === 0 && <p className="text-sm text-white/50">No fields yet.</p>}
        {section.fields.map((field) =>
          editable ? (
            <SectionFieldRow key={field.id} slug={slug} kind={section.kind} field={field} />
          ) : (
            <div key={field.id} className="text-sm">
              <span className="font-medium text-white/70">{field.key}: </span>
              <span className="text-white/90">
                {typeof field.value === "string" ? field.value : JSON.stringify(field.value)}
              </span>
            </div>
          )
        )}
      </div>
      {editable && <SectionAddFieldForm slug={slug} kind={section.kind} />}
    </div>
  );
}

function CuratedFieldForm({
  slug,
  kind,
  item,
  field,
  editable = true,
}: {
  slug: string;
  kind: string;
  item: { key: string; label: string; placeholder: string; rows?: number };
  field?: SectionField;
  editable?: boolean;
}) {
  const [saveError, saveAction, savePending] = useActionState(upsertFieldAction, null);
  const [deleteError, deleteAction, deletePending] = useActionState(deleteFieldAction, null);
  useActionToast(saveError, savePending, { successMessage: "Saved." });
  useActionToast(deleteError, deletePending, { successMessage: "Cleared." });

  const value = typeof field?.value === "string" ? field.value : "";
  if (!editable) {
    return (
      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-white/80">{item.label}</span>
        <p className="whitespace-pre-wrap rounded-xl border border-beedero-border bg-white/5 px-3 py-2 text-beedero-white">
          {value || "—"}
        </p>
      </div>
    );
  }

  return (
    <form action={saveAction} className="flex flex-col gap-2">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="key" value={item.key} />
      <label className="flex flex-col gap-1.5 text-sm font-medium text-white/80">
        {item.label}
        <textarea
          name="value"
          rows={item.rows ?? 3}
          placeholder={item.placeholder}
          defaultValue={value}
          className="rounded-xl border border-beedero-border bg-black px-3 py-2 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        />
      </label>
      <div className="flex items-center gap-2">
        <button
          disabled={savePending}
          className="rounded-lg bg-beedero-yellow px-3 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white disabled:opacity-50"
        >
          {savePending ? "Saving..." : `Save ${item.label}`}
        </button>
        {field && (
          <button
            formAction={deleteAction}
            disabled={deletePending}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface disabled:opacity-50"
          >
            {deletePending ? "Clearing..." : "Clear"}
          </button>
        )}
      </div>
    </form>
  );
}

function CuratedProfileSection({
  slug,
  section,
  kind,
  title,
  description,
  fields,
  optional = false,
  editable = true,
}: {
  slug: string;
  section?: Section;
  kind: string;
  title: string;
  description?: string;
  fields: readonly { key: string; label: string; placeholder: string; rows?: number }[];
  optional?: boolean;
  editable?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-extrabold text-beedero-white">{title}</h3>
            {optional && (
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/55">
                Optional
              </span>
            )}
          </div>
          {description && <p className="mt-1 text-sm text-white/55">{description}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/55">
          public
        </span>
      </div>
      <div className="grid gap-4">
        {fields.map((item) => {
          const field = section?.fields.find((f) => f.key === item.key);
          return (
            <CuratedFieldForm
              key={item.key}
              slug={slug}
              kind={kind}
              item={item}
              field={field}
              editable={editable}
            />
          );
        })}
      </div>
    </div>
  );
}

function AboutProfileSection({
  slug,
  section,
  editable = true,
}: {
  slug: string;
  section?: Section;
  editable?: boolean;
}) {
  return (
    <CuratedProfileSection
      slug={slug}
      section={section}
      kind="about"
      title="About"
      fields={ABOUT_FIELDS}
      editable={editable}
    />
  );
}

function CuratedLinkRow({
  slug,
  linkKey,
  label,
  placeholder,
  field,
}: {
  slug: string;
  linkKey: string;
  label: string;
  placeholder: string;
  field?: SectionField;
}) {
  const [saveError, saveAction, savePending] = useActionState(upsertFieldAction, null);
  const [deleteError, deleteAction, deletePending] = useActionState(deleteFieldAction, null);
  useActionToast(saveError, savePending, { successMessage: "Saved." });
  useActionToast(deleteError, deletePending, { successMessage: "Cleared." });

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-24 shrink-0 font-medium text-white/70">{label}</span>
      <form action={saveAction} className="flex flex-1 items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="kind" value="links" />
        <input type="hidden" name="key" value={linkKey} />
        <input
          name="value"
          placeholder={placeholder}
          defaultValue={typeof field?.value === "string" ? field.value : ""}
          className="flex-1 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        />
        <button
          disabled={savePending}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black disabled:opacity-50"
        >
          {savePending ? "Saving..." : "Save"}
        </button>
      </form>
      {field && (
        <form action={deleteAction}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="kind" value="links" />
          <input type="hidden" name="key" value={linkKey} />
          <button
            disabled={deletePending}
            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface disabled:opacity-50"
          >
            {deletePending ? "Clearing..." : "Clear"}
          </button>
        </form>
      )}
    </div>
  );
}

function CustomLinkRow({ slug, field }: { slug: string; field: SectionField }) {
  const [saveError, saveAction, savePending] = useActionState(upsertFieldAction, null);
  const [deleteError, deleteAction, deletePending] = useActionState(deleteFieldAction, null);
  useActionToast(saveError, savePending, { successMessage: "Saved." });
  useActionToast(deleteError, deletePending, { successMessage: "Removed." });

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-28 shrink-0 truncate text-white/55">{field.key}</span>
      <form action={saveAction} className="flex flex-1 items-center gap-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="kind" value="links" />
        <input type="hidden" name="key" value={field.key} />
        <input
          name="value"
          defaultValue={typeof field.value === "string" ? field.value : JSON.stringify(field.value)}
          className="flex-1 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        />
        <button
          disabled={savePending}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black disabled:opacity-50"
        >
          {savePending ? "Saving..." : "Save"}
        </button>
      </form>
      <form action={deleteAction}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="kind" value="links" />
        <input type="hidden" name="key" value={field.key} />
        <button
          disabled={deletePending}
          className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface disabled:opacity-50"
        >
          {deletePending ? "Removing..." : "Delete"}
        </button>
      </form>
    </div>
  );
}

function AddCustomLinkForm({ slug }: { slug: string }) {
  const [error, formAction, pending] = useActionState(upsertFieldAction, null);
  useActionToast(error, pending, { successMessage: "Added." });

  return (
    <form
      action={formAction}
      className="mt-3 flex items-center gap-2 border-t border-dashed border-beedero-border pt-3"
    >
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value="links" />
      <input
        name="key"
        placeholder="label, e.g. crunchbase"
        required
        className="w-32 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
      />
      <input name="value" placeholder="url" required className="flex-1 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60" />
      <button
        disabled={pending}
        className="rounded-lg bg-beedero-yellow px-3 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white disabled:opacity-50"
      >
        {pending ? "Adding..." : "Add"}
      </button>
    </form>
  );
}

function LinksTab({
  slug,
  section,
  editable = true,
}: {
  slug: string;
  section?: Section;
  editable?: boolean;
}) {
  const fields = section?.fields ?? [];
  const curatedKeys = new Set(CURATED_LINKS.map((l) => l.key));
  const customFields = fields.filter((f) => !curatedKeys.has(f.key));

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
        <h3 className="font-extrabold text-beedero-white">Website &amp; social media</h3>
        <p className="mt-1 text-sm text-white/55">
          Shown on your public profile so investors and partners can find you.
        </p>
        <div className="mt-4 flex flex-col gap-3">
          {CURATED_LINKS.map(({ key, label, placeholder }) => {
            const field = fields.find((f) => f.key === key);
            if (!editable) {
              const value = typeof field?.value === "string" ? field.value : "";
              return (
                <div key={key} className="flex items-center gap-2 text-sm">
                  <span className="w-24 shrink-0 font-medium text-white/70">{label}</span>
                  <span className="min-w-0 flex-1 truncate text-white/90">{value || "—"}</span>
                </div>
              );
            }
            return (
              <CuratedLinkRow
                key={key}
                slug={slug}
                linkKey={key}
                label={label}
                placeholder={placeholder}
                field={field}
              />
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
        <h3 className="font-extrabold text-beedero-white">Other links</h3>
        <div className="mt-3 flex flex-col gap-2">
          {customFields.length === 0 && <p className="text-sm text-white/50">No custom links yet.</p>}
          {customFields.map((field) =>
            editable ? (
              <CustomLinkRow key={field.id} slug={slug} field={field} />
            ) : (
              <div key={field.id} className="flex items-center gap-2 text-sm">
                <span className="w-24 shrink-0 font-medium text-white/70">{field.key}</span>
                <span className="min-w-0 flex-1 truncate text-white/90">
                  {typeof field.value === "string" ? field.value : "—"}
                </span>
              </div>
            )
          )}
        </div>
        {editable && <AddCustomLinkForm slug={slug} />}
      </div>
    </div>
  );
}

function PublicProfileShareCard({ slug, members }: { slug: string; members: Member[] }) {
  const publicUrl = `${SITE_URL}/o/${slug}`;
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 shadow-sm">
      <h3 className="font-extrabold text-beedero-white">Public profile</h3>
      <p className="mt-1 text-sm text-white/55">
        Share your organization&apos;s public page with investors and partners.
      </p>
      {members.length > 0 && (
        <div className="mt-4 rounded-xl border border-beedero-border bg-white/5 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-white/55">Team on public page</p>
          <ul className="mt-3 flex flex-col gap-2">
            {members.map((member) => (
              <li key={member.id}>
                {member.handle ? (
                  <Link
                    href={`/p/${member.handle}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 rounded-lg px-1 py-1 transition-colors hover:bg-beedero-yellow/20"
                  >
                    <TeamMemberAvatar name={member.full_name} profilePicture={member.profile_picture} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-beedero-white underline decoration-beedero-yellow decoration-2 underline-offset-2">
                        {member.full_name}
                      </span>
                      {(member.title || member.handle) && (
                        <span className="block truncate text-xs text-white/55">
                          {member.title || formatAtHandle(member.handle)}
                        </span>
                      )}
                    </span>
                  </Link>
                ) : (
                  <div className="flex items-center gap-2.5 px-1 py-1">
                    <TeamMemberAvatar name={member.full_name} profilePicture={member.profile_picture} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white/90">{member.full_name}</span>
                      {member.title && (
                        <span className="block truncate text-xs text-white/55">{member.title}</span>
                      )}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
        <QRCodeSVG
          value={publicUrl}
          size={96}
          className="mx-auto shrink-0 rounded-lg border border-beedero-border bg-white p-2 sm:mx-0"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="rounded-xl border border-beedero-border bg-white/5 px-3 py-2.5">
            <p className="text-xs font-medium text-white/55">Public URL</p>
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 block truncate text-sm font-semibold text-beedero-white underline decoration-beedero-yellow decoration-2 underline-offset-4"
            >
              {publicUrl.replace(/^https?:\/\//, "")}
            </a>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyLink()}
              className="rounded-lg bg-beedero-yellow px-3 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-yellow"
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-beedero-border bg-black px-3 py-1.5 text-xs font-semibold text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black"
            >
              Open profile
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function PublicPageShare({ slug }: { slug: string }) {
  const publicUrl = `${SITE_URL}/o/${slug}`;

  return (
    <div className="flex flex-col gap-3 rounded-xl border-2 border-beedero-border bg-white/5 p-3 lg:self-start">
      <QRCodeSVG value={publicUrl} size={72} className="mx-auto shrink-0 rounded-md bg-white p-1 lg:mx-0" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-xs font-medium text-white/55">Public page</p>
        <a
          href={publicUrl}
          target="_blank"
          rel="noreferrer"
          className="truncate text-sm font-semibold text-beedero-white underline"
        >
          {publicUrl.replace(/^https?:\/\//, "")}
        </a>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(publicUrl)}
          className="self-start text-xs font-semibold text-white/55 hover:text-beedero-white"
        >
          Copy link
        </button>
      </div>
    </div>
  );
}

function deltaTrendClass(value: number) {
  return value > 0 ? "text-success" : "text-danger";
}

/**
 * Overview keeps the profile-strength checklist; the headline numbers that
 * used to sit here moved to Insights, which the workspace sidebar links to.
 */
/**
 * §2.3's "2 of the 5 people on your team are on Beedero".
 *
 * The doc's phrasing implies a denominator — the size of your team — that the
 * platform does not actually know: the org's free-text team section is not
 * joined to any account, and guessing the join would be exactly the invented
 * number §9 forbids. So this states the two counts that are real and are about
 * the same set of named people: how many have confirmed a role here, and how
 * many were asked and haven't answered. The gap is the point either way.
 *
 * Nothing is shown to an org that has asked nobody — an empty nudge is still a
 * nudge, and this one has no number behind it yet.
 */
function TeamOnBeederoPanel({ confirmed, awaiting }: { confirmed: number; awaiting: number }) {
  if (confirmed === 0 && awaiting === 0) return null;
  return (
    <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 shadow-sm">
      <p className="text-sm font-extrabold text-beedero-white">
        {confirmed === 0
          ? "Nobody has confirmed a role here yet"
          : `${confirmed} ${confirmed === 1 ? "person has" : "people have"} confirmed a role with your organisation`}
      </p>
      <p className="mt-1.5 text-sm text-white/70">
        {awaiting > 0
          ? `${awaiting} more ${awaiting === 1 ? "hasn't" : "haven't"} answered yet. A role the person confirms themselves counts for more than one you type in — it's their word, not yours.`
          : "A role the person confirms themselves counts for more than one you type in. Invite the rest of the team from the Affiliations tab."}
      </p>
    </div>
  );
}

/**
 * What used to be "Profile strength" (a meter, a checklist and the Publish
 * button) now lives in the verification ladder above, which is the one meter
 * the workspace shows. What is left here is what the ladder does not say: the
 * public page once it exists, and who on the team has answered.
 */
function OverviewTab({
  slug,
  onboarding,
  canManage,
  confirmedTeam,
  awaitingTeam,
}: {
  slug: string;
  onboarding: Onboarding;
  canManage: boolean;
  confirmedTeam: number;
  awaitingTeam: number;
}) {
  return (
    <div className="flex flex-col gap-4">
      {onboarding.status === "live" && (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 shadow-sm">
          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold text-beedero-white">Your public page</h3>
            <p className="mt-1 text-sm text-white/55">Share it anywhere — it works for people without an account.</p>
          </div>
          <PublicPageShare slug={slug} />
        </div>
      )}
      {canManage && <TeamOnBeederoPanel confirmed={confirmedTeam} awaiting={awaitingTeam} />}
    </div>
  );
}

function InsightsTab({
  stats,
  presence,
}: {
  stats: Stats;
  presence: VitalityInfo["presence"] | null;
}) {
  return (
    <div className="flex flex-col gap-4">
      {presence && <PresenceSignalsPanel presence={presence} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 shadow-sm">
          <p className="text-sm font-medium text-white/55">Followers</p>
          <p className="mt-2 text-3xl font-semibold text-beedero-white">{stats.followers_count}</p>
          {typeof stats.new_followers === "number" && (
            <p className={`mt-1 text-xs font-semibold ${deltaTrendClass(stats.new_followers)}`}>
              +{stats.new_followers} in the last {stats.range_days ?? 7} days
            </p>
          )}
        </div>
        <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 shadow-sm">
          <p className="text-sm font-medium text-white/55">Profile visitors</p>
          <p className="mt-2 text-3xl font-semibold text-beedero-white">{stats.visitors_count}</p>
          <p className="mt-1 text-xs text-white/50">
            Distinct people outside your organization who viewed this profile.
          </p>
          {typeof stats.profile_views === "number" && (
            <p className={`mt-1 text-xs font-semibold ${deltaTrendClass(stats.profile_views)}`}>
              {stats.profile_views} views in the last {stats.range_days ?? 7} days
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function PostCard({
  slug,
  activity,
  canEdit = true,
}: {
  slug: string;
  activity: OrgActivity;
  canEdit?: boolean;
}) {
  const value = activity.value;
  const [error, formAction, pending] = useActionState(deleteActivityAction, null);
  useActionToast(error, pending, { successMessage: "Post deleted." });
  return (
    <article className="flex flex-col gap-3 rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/55">
          {SECTION_LABELS[activity.kind] ?? activity.kind}
        </span>
        {canEdit && (
          <form
            action={formAction}
            onSubmit={(event) => {
              if (!window.confirm("Delete this post? This cannot be undone.")) event.preventDefault();
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="activity_id" value={activity.id} />
            <button
              disabled={pending}
              className="text-xs font-medium text-danger-strong hover:underline disabled:opacity-50"
            >
              {pending ? "Deleting…" : "Delete"}
            </button>
          </form>
        )}
      </div>
      {value.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" src={value.image} alt="" className="max-h-72 w-full rounded-xl object-cover" />
      )}
      <h3 className="text-lg font-extrabold text-beedero-white">{value.title ?? "Update"}</h3>
      {value.body && <p className="text-sm leading-6 text-white/70">{value.body}</p>}
      {activity.kind === "events" && value.occurred_at && value.ends_at ? (
        <p className="text-xs text-white/50">
          {formatDateTime(value.occurred_at)} – {formatDateTime(value.ends_at)}
        </p>
      ) : (
        value.occurred_at && <p className="text-xs text-white/50">{formatDate(value.occurred_at)}</p>
      )}
    </article>
  );
}

function ActivityTab({
  slug,
  activities,
  postingStatus,
  suggestedTitle,
  suggestedBody,
  canEdit = true,
}: {
  slug: string;
  activities: OrgActivity[];
  postingStatus: PostingStatus;
  suggestedTitle?: string;
  suggestedBody?: string;
  canEdit?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <OrgPostComposer
          slug={slug}
          postingStatus={postingStatus}
          suggestedTitle={suggestedTitle}
          suggestedBody={suggestedBody}
        />
      ) : (
        <p className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-4 text-sm text-white/55">
          Choose a plan to post updates.
        </p>
      )}
      {activities.length === 0 && (
        <p className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-4 text-sm text-white/55">
          No posts yet
          {canEdit ? ". Share an update above to show investors you&apos;re active." : "."}
        </p>
      )}
      {activities.map((activity) => (
        <PostCard key={activity.id} slug={slug} activity={activity} canEdit={canEdit} />
      ))}
    </div>
  );
}

function TeamMemberAvatar({ name, profilePicture }: { name: string; profilePicture?: string | null }) {
  if (profilePicture) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img loading="lazy" src={profilePicture} alt="" className="size-9 shrink-0 rounded-full object-cover" />
    );
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white/55">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function MemberSkills({ slug, member, canManage }: { slug: string; member: Member; canManage: boolean }) {
  const skills = member.skills ?? [];
  if (skills.length === 0) return null;

  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {skills.map((skill) => (
        <span
          key={skill.id}
          className="inline-flex items-center gap-1.5 rounded-full border border-beedero-border bg-black px-2 py-0.5 text-[11px] font-medium text-white/70"
        >
          {skill.skill}
          {skill.status === "org_confirmed" ? (
            <span className="text-[10px] font-bold text-success">confirmed</span>
          ) : canManage ? (
            <form action={confirmMembershipSkillAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="member_id" value={member.id} />
              <input type="hidden" name="skill_id" value={skill.id} />
              <button
                type="submit"
                className="text-[10px] font-bold text-beedero-yellow underline underline-offset-2 hover:text-beedero-white"
              >
                Confirm
              </button>
            </form>
          ) : null}
        </span>
      ))}
    </div>
  );
}

function TeamSection({ slug, members, canManage }: { slug: string; members: Member[]; canManage: boolean }) {
  return (
    <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
      <h3 className="font-extrabold text-beedero-white">Team</h3>
      <p className="mt-1 text-sm text-white/55">
        {canManage
          ? "Set each person’s role on the team — e.g. CEO, Designer, Advisor."
          : "People who belong to this organization."}
      </p>
      <div className="mt-3 flex flex-col gap-3">
        {members.map((member) => (
          <MemberRow key={member.id} slug={slug} member={member} canManage={canManage} />
        ))}
      </div>
    </div>
  );
}

function MemberRow({ slug, member, canManage }: { slug: string; member: Member; canManage: boolean }) {
  const [removeError, removeAction, removePending] = useActionState(removeMemberAction, null);
  const [confirmError, confirmAction, confirmPending] = useActionState(
    confirmMembershipDetailsAction,
    null
  );
  useActionToast(removeError, removePending, { successMessage: "Member removed." });
  useActionToast(confirmError, confirmPending, { successMessage: "Details confirmed." });
  const pendingDetails = member.details_status === "pending";
  return (
    <div
      className={`flex flex-col gap-2 rounded-xl border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
        pendingDetails
          ? "border-beedero-yellow/60 bg-beedero-yellow/10"
          : "border-beedero-border bg-white/5"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <TeamMemberAvatar name={member.full_name} profilePicture={member.profile_picture} />
        <div className="min-w-0">
          {member.handle ? (
            <Link
              href={`/p/${member.handle}`}
              target="_blank"
              rel="noreferrer"
              className="truncate font-medium text-beedero-white underline decoration-beedero-yellow decoration-2 underline-offset-2 hover:text-beedero-white/80"
            >
              {member.full_name}
            </Link>
          ) : (
            <p className="truncate font-medium text-beedero-white">{member.full_name}</p>
          )}
          <p className="text-[11px] font-medium uppercase tracking-wide text-white/50">
            {membershipAccessLabel(member.role)}
            {pendingDetails ? " · Details pending confirmation" : ""}
          </p>
          <MemberSkills slug={slug} member={member} canManage={canManage} />
        </div>
      </div>
      {canManage ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {pendingDetails && (
            <form action={confirmAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="member_id" value={member.id} />
              <button
                type="submit"
                disabled={confirmPending}
                className="rounded-lg bg-beedero-yellow px-2.5 py-1.5 text-xs font-bold text-beedero-black hover:opacity-90 disabled:opacity-50"
              >
                {confirmPending ? "Confirming…" : "Confirm details"}
              </button>
            </form>
          )}
          <form action={updateMemberTitleAction} className="flex min-w-[12rem] flex-1 sm:flex-none">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="member_id" value={member.id} />
            <input
              name="title"
              defaultValue={member.title ?? ""}
              placeholder="Role on the team"
              onBlur={(event) => event.currentTarget.form?.requestSubmit()}
              className="w-full rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
            />
          </form>
          <form
            action={removeAction}
            onSubmit={(event) => {
              if (!window.confirm(`Remove ${member.full_name} from the team?`)) event.preventDefault();
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="member_id" value={member.id} />
            <button
              disabled={removePending}
              className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface disabled:opacity-50"
            >
              {removePending ? "Removing…" : "Remove"}
            </button>
          </form>
        </div>
      ) : (
        <span className="text-sm text-white/70">{member.title || "Team member"}</span>
      )}
    </div>
  );
}

function InvitesSection({ slug, invites }: { slug: string; invites: Invite[] }) {
  return (
    <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
      <h3 className="font-extrabold text-beedero-white">Invite links</h3>
      <p className="mt-1 text-sm text-white/55">Share a link to let someone join your team directly.</p>
      <div className="mt-3 flex flex-col gap-2">
        {invites.length === 0 && <p className="text-sm text-white/50">No active invite links.</p>}
        {invites.map((invite) => (
          <div
            key={invite.id}
            className="flex flex-col gap-2 rounded-xl border border-beedero-border bg-white/5 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-white/70">/invite/{invite.token}</p>
              <p className="text-xs text-white/50">{invite.role} · single use</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}/invite/${invite.token}`)}
                className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black"
              >
                Copy link
              </button>
              <form action={revokeInviteAction}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="invite_id" value={invite.id} />
                <button className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface">
                  Revoke
                </button>
              </form>
            </div>
          </div>
        ))}
      </div>
      <form
        action={createInviteAction}
        className="mt-3 flex items-center gap-2 border-t border-dashed border-beedero-border pt-3"
      >
        <input type="hidden" name="slug" value={slug} />
        <select name="role" className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60">
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button className="rounded-lg bg-beedero-yellow px-3 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white">
          Create invite link
        </button>
      </form>
    </div>
  );
}

function ProfileAdminSection({
  slug,
  members,
  invites,
  canManage,
}: {
  slug: string;
  members: Member[];
  invites: Invite[];
  canManage: boolean;
}) {
  return (
    <>
      <TeamSection slug={slug} members={members} canManage={canManage} />
      {canManage && <InvitesSection slug={slug} invites={invites} />}
      <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
        <h3 className="font-extrabold text-beedero-white">Access</h3>
        <p className="mt-1 text-sm text-white/55">
          Grant restricted or private sections to specific people, organizations, or roles.
        </p>
        <Link
          href={`/dashboard/${slug}/access`}
          className="mt-3 inline-flex text-sm font-semibold text-beedero-white underline decoration-beedero-yellow decoration-2 underline-offset-4"
        >
          Manage granted access
        </Link>
      </div>
    </>
  );
}

const ROUND_STAGE_LABELS: Record<string, string> = {
  pre_seed: "Pre-seed",
  seed: "Seed",
  series_a: "Series A",
  safe: "SAFE",
  loan: "Loan",
};

function formatInterestRate(rate: string | number | null, negotiable: boolean) {
  if (rate == null || rate === "") return "—";
  const label = `${Number(rate)}%`;
  return negotiable ? `${label} · negotiable` : label;
}

function OpenRoundForm({ slug, kind }: { slug: string; kind: OrgKind }) {
  const startup = kind === "startup";
  const [stage, setStage] = useState(ROUND_STAGES[kind][0]?.value ?? "pre_seed");
  const loan = stage === "loan";
  const safe = stage === "safe";
  const needsValuation = !loan && (startup || safe);
  const needsAsk = loan || safe || startup;

  return (
    <form action={openRoundAction} className="mt-4 flex flex-col gap-3">
      <input type="hidden" name="slug" value={slug} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
          Stage
          <select
            name="stage"
            value={stage}
            onChange={(event) => setStage(event.target.value)}
            className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
          >
            {ROUND_STAGES[kind].map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {!loan && (
          <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
            {safe ? "Valuation cap" : "Valuation"}
            <input
              name="valuation"
              type="number"
              placeholder={safe ? "Valuation cap" : "Valuation"}
              required={needsValuation}
              min={needsValuation ? 1 : undefined}
              className="w-32 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
            />
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
          Ask
          <input
            name="ask_amount"
            type="number"
            placeholder="Ask"
            required={needsAsk}
            min={needsAsk ? 1 : undefined}
            className="w-32 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
          />
        </label>
        {loan && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
              Interest rate
              <input
                name="interest_rate"
                type="number"
                placeholder="%"
                required
                min={0.01}
                step={0.01}
                className="w-28 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
              />
            </label>
            <label className="flex items-center gap-2 pb-1.5 text-sm font-medium text-white/80">
              <input
                type="checkbox"
                name="interest_negotiable"
                className="size-4 rounded border-beedero-border"
              />
              Negotiable
            </label>
          </>
        )}
        <button className="rounded-xl bg-beedero-yellow px-4 py-2 text-sm font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white">
          Open round
        </button>
      </div>
      {safe && (
        <p className="text-xs text-white/55">
          A SAFE lets investors fund the startup now for shares later. It converts at the next
          priced round, at most at this valuation cap. Ownership sold is the ask divided by the cap.
        </p>
      )}
      <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
        Use of funds <span className="font-normal text-white/40">(optional)</span>
        <textarea
          name="use_of_funds"
          rows={3}
          placeholder="How you plan to use the money"
          className="w-full rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
        />
      </label>
    </form>
  );
}

function FundraisingTab({
  slug,
  kind,
  isFundraising,
  openToLoan,
  fundraiseSections,
  roundHistory,
  canEdit = true,
}: {
  slug: string;
  kind: OrgKind;
  isFundraising: boolean;
  openToLoan: boolean;
  fundraiseSections: Section[];
  roundHistory: FundraiseRound[];
  canEdit?: boolean;
}) {
  // A startup raises pre-seed, a SAFE or a loan, with the ask and a valuation
  // except on a loan (backend orgs/kinds.py).
  const startup = kind === "startup";
  const roundOpen = isFundraising || openToLoan;
  const openRound = roundHistory.find((round) => round.is_open);
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-beedero-white">Fundraising round</h3>
            <p className="mt-1 text-sm text-white/55">
              {openToLoan
                ? "A loan is currently open."
                : isFundraising
                  ? "A round is currently open."
                  : "No round is open right now."}
            </p>
            {openRound?.stage === "loan" && (
              <p className="mt-1 text-xs text-white/55">
                Ask {formatCurrency(openRound.ask_amount)} · interest{" "}
                {formatInterestRate(openRound.interest_rate, openRound.interest_negotiable)}
              </p>
            )}
            {openRound && openRound.stage !== "loan" && (
              <p className="mt-1 text-xs text-white/55">
                Ask {formatCurrency(openRound.ask_amount)} ·{" "}
                {openRound.stage === "safe" ? "valuation cap" : "valuation"}{" "}
                {formatCurrency(openRound.valuation)}
              </p>
            )}
            {openRound?.use_of_funds && (
              <p className="mt-1 text-xs text-white/55">Use of funds: {openRound.use_of_funds}</p>
            )}
            {startup && (
              <p className="mt-1 text-xs text-white/55">
                Startups raise pre-seed, a SAFE or a loan. Each round needs the ask and, except for
                a loan, a valuation. A SAFE uses that valuation as its cap. Use of funds is
                optional. A loan also needs an interest rate and whether that rate is negotiable.
                Seed and Series A rounds, and investments recorded on your page, open once
                you&apos;re a company.
              </p>
            )}
          </div>
          {canEdit && roundOpen && (
            <form action={closeRoundAction} className="flex items-end gap-2">
              <input type="hidden" name="slug" value={slug} />
              <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
                Raised
                <input
                  name="raised_amount"
                  type="number"
                  placeholder="Raised amount"
                  className="w-32 rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60"
                />
              </label>
              <button className="rounded-xl border border-red-300 px-4 py-2 text-sm font-medium text-danger-strong hover:bg-danger-surface">
                Close round
              </button>
            </form>
          )}
        </div>
        {canEdit && !roundOpen && <OpenRoundForm slug={slug} kind={kind} />}
      </div>

      <div className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
        <h3 className="font-extrabold text-beedero-white">Round history</h3>
        {roundHistory.length === 0 ? (
          <p className="mt-2 text-sm text-white/55">
            {roundOpen
              ? "No closed rounds yet."
              : "No rounds opened yet. Use the form above when you're ready to raise."}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-beedero-border text-xs font-medium uppercase tracking-wide text-white/55">
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4">Opened</th>
                  <th className="py-2 pr-4">Closed</th>
                  <th className="py-2 pr-4">Ask</th>
                  <th className="py-2 pr-4">Valuation</th>
                  <th className="py-2 pr-4">Interest</th>
                  <th className="py-2 pr-4">Raised</th>
                </tr>
              </thead>
              <tbody>
                {roundHistory.map((round) => (
                  <tr key={round.id} className="border-b border-beedero-border last:border-0">
                    <td className="py-2 pr-4">
                      {ROUND_STAGE_LABELS[round.stage] ?? round.stage}
                      {round.is_open && (
                        <span className="ml-2 rounded-full bg-beedero-yellow px-2 py-0.5 text-[10px] font-bold text-beedero-black">
                          Open
                        </span>
                      )}
                      {round.use_of_funds && (
                        <p className="mt-1 max-w-xs text-xs text-white/45">{round.use_of_funds}</p>
                      )}
                    </td>
                    <td className="py-2 pr-4">{formatDate(round.opened_at)}</td>
                    <td className="py-2 pr-4">{formatDate(round.closed_at)}</td>
                    <td className="py-2 pr-4">{formatCurrency(round.ask_amount)}</td>
                    <td className="py-2 pr-4">
                      {round.stage === "loan" ? "—" : formatCurrency(round.valuation)}
                    </td>
                    <td className="py-2 pr-4">
                      {round.stage === "loan"
                        ? formatInterestRate(round.interest_rate, round.interest_negotiable)
                        : "—"}
                    </td>
                    <td className="py-2 pr-4">{formatCurrency(round.raised_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {fundraiseSections.length === 0 && (
        <p className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-4 text-sm text-white/55">
          No fundraise sections yet.
        </p>
      )}
      {fundraiseSections.map((section) => (
        <SectionCard key={section.id} slug={slug} section={section} editable={canEdit} />
      ))}
    </div>
  );
}

function OrgBasicsForm({ org, canManage }: { org: OrgBasics; canManage: boolean }) {
  const [status, formAction, pending] = useActionState(updateOrgProfileAction, null);
  useActionToast(status, pending, {
    successMessage: "Saved.",
    isSuccess: (message) => message === "saved",
  });

  return (
    <form
      action={formAction}
      className="grid gap-3 rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm sm:grid-cols-2"
    >
      <input type="hidden" name="slug" value={org.slug} />
      <div className="sm:col-span-2">
        <h3 className="font-extrabold text-beedero-white">Company details</h3>
        <p className="mt-1 text-sm font-semibold text-white/70">@{org.slug}</p>
        <p className="mt-1 text-sm text-white/55">Required to publish your organization profile.</p>
      </div>
      <label className="flex flex-col gap-1 text-xs font-medium text-white/70 sm:col-span-2">
        One-liner
        <input
          name="one_liner"
          defaultValue={org.one_liner}
          maxLength={140}
          required
          disabled={!canManage}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60 disabled:bg-white/5"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-white/70 sm:col-span-2">
        <span>
          Stage{" "}
          <span className="font-normal text-white/50">— how far along is your company?</span>
        </span>
        <select
          name="stage"
          defaultValue={org.stage}
          required
          disabled={!canManage}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60 disabled:bg-white/5"
        >
          <option value="" disabled>
            Choose your stage
          </option>
          {STAGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} — {option.description}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-white/70">
        Sector
        <select
          name="sector"
          defaultValue={org.sector}
          required
          disabled={!canManage}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60 disabled:bg-white/5"
        >
          <option value="" disabled>
            Select sector
          </option>
          {SECTOR_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-white/70 sm:col-span-2">
        <span>
          {GEO_FIELD_LABEL}{" "}
          <span className="font-normal text-white/50">— where your HQ and main team are</span>
        </span>
        <select
          name="geo"
          defaultValue={org.geo}
          required
          disabled={!canManage}
          className="rounded-lg border border-beedero-border bg-black px-2.5 py-1.5 text-sm text-beedero-white outline-none focus:border-beedero-black focus:ring-2 focus:ring-beedero-yellow/60 disabled:bg-white/5"
        >
          <option value="" disabled>
            Choose where you&apos;re based
          </option>
          {GEO_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} — {option.description}
            </option>
          ))}
        </select>
        <span className="font-normal leading-relaxed text-white/50">{GEO_FIELD_HELP}</span>
      </label>
      {canManage && (
        <div className="flex items-center gap-3 sm:col-span-2">
          <button
            disabled={pending}
            className="self-start rounded-lg border border-beedero-border bg-black px-3 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow hover:text-beedero-black disabled:opacity-50"
          >
            {pending ? "Saving..." : "Save"}
          </button>
        </div>
      )}
    </form>
  );
}

function ShareTab({
  slug,
  orgName,
  canManage,
  isOwner,
  badgeEmbed,
  vitality,
  linksSection,
  members,
}: {
  slug: string;
  orgName: string;
  canManage: boolean;
  isOwner: boolean;
  badgeEmbed: BadgeEmbedInfo | null;
  vitality: VitalityInfo | null;
  linksSection?: Section;
  members: Member[];
}) {
  return (
    <div className="flex flex-col gap-4">
      <PublicProfileShareCard slug={slug} members={members} />

      {canManage && badgeEmbed && vitality && (
        <BadgeEmbedPanel embed={badgeEmbed} badge={vitality.badge} />
      )}

      <LinksTab slug={slug} section={linksSection} editable={canManage} />

      {isOwner && <DeleteOrgSection slug={slug} name={orgName} />}
    </div>
  );
}

function CalendarTab({
  slug,
  events,
  postingStatus,
  canEdit = true,
}: {
  slug: string;
  events: CalendarEvent[];
  postingStatus: PostingStatus;
  canEdit?: boolean;
}) {
  const [roleFilter, setRoleFilter] = useState<EventRoleFilter>("all");

  const createdEvents = useMemo(
    () => events.filter((event) => event.role !== "attending"),
    [events]
  );
  const attendingEvents = useMemo(
    () => events.filter((event) => event.role === "attending"),
    [events]
  );
  const filteredEvents = useMemo(() => {
    if (roleFilter === "created") return createdEvents;
    if (roleFilter === "attending") return attendingEvents;
    return events;
  }, [events, roleFilter, createdEvents, attendingEvents]);

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <OrgPostComposer
          slug={slug}
          postingStatus={postingStatus}
          defaultKind="event"
          compactCreateButton
        />
      ) : (
        <p className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-4 text-sm text-white/55">
          Choose a plan to create events.
        </p>
      )}
      <EventsCalendar
        events={filteredEvents}
        full
        roleFilter={roleFilter}
        onRoleFilterChange={setRoleFilter}
        roleCounts={{
          created: createdEvents.length,
          attending: attendingEvents.length,
        }}
      />
    </div>
  );
}

export function OrgTabs({
  slug,
  org,
  sections,
  activities,
  events,
  isFundraising,
  openToLoan,
  roundHistory,
  postingStatus,
  stats,
  members,
  invites,
  canManage,
  isOwner,
  onboarding,
  badgeEmbed,
  vitality,
  jobs,
  affiliations,
  teamInvites,
  inviteQuota,
  billing,
  suggestedTitle,
  suggestedBody,
  active,
}: {
  slug: string;
  org: OrgBasics;
  sections: Section[];
  activities: OrgActivity[];
  events: CalendarEvent[];
  isFundraising: boolean;
  openToLoan: boolean;
  roundHistory: FundraiseRound[];
  postingStatus: PostingStatus;
  stats: Stats;
  members: Member[];
  invites: Invite[];
  canManage: boolean;
  isOwner: boolean;
  onboarding: Onboarding;
  badgeEmbed: BadgeEmbedInfo | null;
  vitality: VitalityInfo | null;
  jobs: JobSummary[];
  affiliations: AffiliationSummary[];
  teamInvites: TeamInviteSummary[];
  inviteQuota: TeamInviteQuota | null;
  billing: OrgBilling | null;
  suggestedTitle?: string;
  suggestedBody?: string;
  active: OrgTabId;
}) {
  const aboutSection = sections.find((s) => s.kind === "about");
  const productsSection = sections.find((s) => s.kind === "products");
  const marketSection = sections.find((s) => s.kind === "market_thesis");
  const fundraiseSections = sections.filter((s) => FUNDRAISE_KINDS.includes(s.kind));
  const linksSection = sections.find((s) => s.kind === "links");
  const kind: OrgKind = org.kind ?? "company";
  // A company's registry is a rung of its ladder; a startup's is how it
  // becomes a company, so it comes from the ladder's `registry` instead.
  const registryRung =
    kind === "startup"
      ? onboarding.ladder?.registry
      : onboarding.ladder?.rungs.find((rung) => rung.key === "registry_confirmed");
  // A startup's co-founder roles are a section of their own, so they leave
  // the jobs board (components/org-workspace/CofoundersTab.tsx).
  const cofounderRoles = jobs.filter((job) => job.engagement_type === "cofounder");
  const listedJobs = kind === "startup" ? jobs.filter((job) => job.engagement_type !== "cofounder") : jobs;
  // Owners keep billing actions; the rest of the workspace is read-only until
  // the organisation has a plan (billing.has_access).
  const canEdit = canManage && (billing?.has_access ?? true);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {active === "overview" && (
        <OverviewTab
          slug={slug}
          onboarding={onboarding}
          canManage={canEdit}
          confirmedTeam={affiliations.filter((item) => item.status === "verified").length}
          awaitingTeam={
            affiliations.filter((item) => item.status === "pending").length +
            teamInvites.filter((item) => item.answer === "open").length
          }
        />
      )}

      {active === "insights" && (
        <InsightsTab stats={stats} presence={vitality?.presence ?? null} />
      )}

      {active === "calendar" && (
        <CalendarTab slug={slug} events={events} postingStatus={postingStatus} canEdit={canEdit} />
      )}

      {active === "activity" && (
        <ActivityTab
          slug={slug}
          activities={activities}
          postingStatus={postingStatus}
          suggestedTitle={suggestedTitle}
          suggestedBody={suggestedBody}
          canEdit={canEdit}
        />
      )}

      {active === "profile" && (
        <div className="flex flex-col gap-4">
          {/* Its own card: the logo uploader is a form of its own, so it cannot
              be nested inside the company-details form. */}
          <div className="flex items-center gap-4 rounded-2xl border-2 border-beedero-border bg-beedero-black p-5 shadow-sm">
            <OrgLogoForm slug={org.slug} logo={org.logo} name={org.name} editable={canEdit} />
            <div>
              <h3 className="font-extrabold text-beedero-white">Logo</h3>
              <p className="mt-1 text-sm text-white/55">
                {canEdit
                  ? "A square image works best — hover the logo to replace it."
                  : billing && !billing.has_access
                    ? "Choose a plan to change the logo."
                    : "Owners and admins can change the logo."}
              </p>
            </div>
          </div>
          <OrgBasicsForm org={org} canManage={canEdit} />
          <AboutProfileSection slug={slug} section={aboutSection} editable={canEdit} />
          <CuratedProfileSection
            slug={slug}
            section={productsSection}
            kind="products"
            title="Products"
            description="Help investors understand what you sell or offer."
            fields={PRODUCTS_FIELDS}
            optional
            editable={canEdit}
          />
          <CuratedProfileSection
            slug={slug}
            section={marketSection}
            kind="market_thesis"
            title="Market thesis"
            description="Explain the problem, market, and timing. Use Market to describe where you operate or sell — that is separate from Based in above."
            fields={MARKET_THESIS_FIELDS}
            optional
            editable={canEdit}
          />
        </div>
      )}

      {active === "team" && (
        <div className="flex flex-col gap-4">
          <ProfileAdminSection
            slug={slug}
            members={members}
            invites={invites}
            canManage={canEdit}
          />
        </div>
      )}

      {active === "affiliations" && (
        <div className="flex flex-col gap-4">
          <AffiliationsTab
            slug={slug}
            affiliations={affiliations}
            teamInvites={teamInvites}
            inviteQuota={inviteQuota}
            canManage={canEdit}
          />
          {canEdit && registryRung && (
            <CompanyRegistryCard slug={slug} rung={registryRung} kind={kind} name={org.name} />
          )}
        </div>
      )}

      {active === "cofounders" && kind === "startup" && (
        <CofoundersTab slug={slug} name={org.name} roles={cofounderRoles} canManage={canEdit} />
      )}

      {active === "jobs" && <JobsTab slug={slug} jobs={listedJobs} canManage={canEdit} kind={kind} />}

      {active === "fundraising" && (
        <FundraisingTab
          slug={slug}
          kind={kind}
          isFundraising={isFundraising}
          openToLoan={openToLoan}
          canEdit={canEdit}
          fundraiseSections={fundraiseSections}
          roundHistory={roundHistory}
        />
      )}

      {/* Plan tab: current subscription, checkout and invoices. */}
      {active === "billing" && (
        <OrgBillingPanel name={org.name} slug={slug} billing={billing} canManage={canManage} />
      )}

      {active === "share" && (
        <ShareTab
          slug={slug}
          orgName={org.name}
          canManage={canEdit}
          // Not canEdit: an organisation with no plan can still be closed,
          // which is the whole point of letting it lapse (billing/access.py).
          isOwner={isOwner}
          badgeEmbed={badgeEmbed}
          vitality={vitality}
          linksSection={linksSection}
          members={members}
        />
      )}
    </div>
  );
}
