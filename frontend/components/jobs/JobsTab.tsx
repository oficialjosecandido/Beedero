"use client";

import Link from "next/link";
import { useState } from "react";

import { closeJobAction, deleteJobAction, renewJobAction } from "@/app/(app)/dashboard/job-actions";
import { EmptyState } from "@/components/EmptyState";
import { formatDate } from "@/lib/format";
import { engagementTypeLabel, locationTypeLabel } from "@/lib/job-options";
import type { OrgKind } from "@/lib/org-kinds";
import type { JobSummary } from "@/lib/types";

import { ApplicationsList } from "./ApplicationsList";
import { JobForm } from "./JobForm";
import { ShareJobButton } from "./ShareJobButton";

const STATUS_LABELS: Record<JobSummary["status"], string> = { draft: "Draft", open: "Open", closed: "Closed" };
const STATUS_STYLES: Record<JobSummary["status"], string> = {
  draft: "bg-zinc-200 text-zinc-600",
  open: "bg-beedero-yellow text-beedero-black",
  closed: "bg-zinc-800 text-beedero-white",
};

type FormMode = "jobs" | "cofounders";

function JobRow({ slug, job, kind, mode }: { slug: string; job: JobSummary; kind: OrgKind; mode: FormMode }) {
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (editing) {
    return <JobForm slug={slug} job={job} kind={kind} mode={mode} onDone={() => setEditing(false)} />;
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-beedero-border bg-beedero-black p-4 text-beedero-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-semibold text-beedero-white">{job.title}</p>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLES[job.status]}`}>
              {STATUS_LABELS[job.status]}
            </span>
          </div>
          <p className="text-xs text-white/55">
            {engagementTypeLabel(job.engagement_type)} · {locationTypeLabel(job.location_type)}
            {job.location_city ? ` · ${job.location_city}` : ""}
          </p>
          {job.expires_at && (
            <p className="text-xs text-white/40">
              {job.status === "open" ? "Expires" : "Expired"} {formatDate(job.expires_at)}
              {job.renewal_count > 0 ? ` · renewed ${job.renewal_count}×` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="rounded-lg border border-beedero-border px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow/20"
          >
            {expanded ? "Hide applicants" : "View applicants"}
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-beedero-border px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow/20"
          >
            Edit
          </button>
          {job.status !== "closed" && (
            <form action={closeJobAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="job_id" value={job.id} />
              <button className="rounded-lg border border-beedero-border px-2.5 py-1.5 text-xs font-medium text-beedero-white hover:bg-beedero-yellow/20">
                Close
              </button>
            </form>
          )}
          {job.status !== "open" && (
            <form action={renewJobAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="job_id" value={job.id} />
              <button className="rounded-lg bg-beedero-yellow px-2.5 py-1.5 text-xs font-bold text-beedero-black hover:bg-beedero-white">
                Renew
              </button>
            </form>
          )}
          <form action={deleteJobAction}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="job_id" value={job.id} />
            <button className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-danger-strong hover:bg-danger-surface">
              Delete
            </button>
          </form>
        </div>
      </div>
      {/* §3.4 — the share row appears the moment a role goes live, which is
          the moment the org has something worth sharing, and stays for the
          seven days the posting lasts rather than flashing once after publish.
          The public page link is here so they can see what a stranger sees
          before they send the link anywhere. */}
      {job.status === "open" && (
        <div className="flex flex-wrap items-center gap-3 border-t border-beedero-border pt-3">
          <ShareJobButton
            jobId={job.id}
            jobTitle={job.title}
            orgSlug={slug}
            orgName={job.org?.name ?? slug}
            tone="dark"
          />
          <Link
            href={`/jobs/${job.id}`}
            className="text-xs font-semibold text-white/55 underline underline-offset-2 hover:text-beedero-white"
          >
            View public page
          </Link>
        </div>
      )}

      {expanded && <ApplicationsList slug={slug} jobId={job.id} />}
    </div>
  );
}

/**
 * The roles an organisation has posted. `mode="cofounders"` is a startup's
 * Co-founders section: the same roles board, only for co-founder roles.
 */
export function JobsTab({
  slug,
  jobs,
  canManage,
  kind = "company",
  mode = "jobs",
}: {
  slug: string;
  jobs: JobSummary[];
  canManage: boolean;
  kind?: OrgKind;
  mode?: FormMode;
}) {
  const [creating, setCreating] = useState(false);
  const cofounders = mode === "cofounders";

  if (!canManage) {
    return (
      <EmptyState
        title={cofounders ? "Co-founder roles" : "Jobs"}
        description={`${cofounders ? "Co-founder roles are" : "Job management is"} only available to organization owners and admins.`}
        tone="dark"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {creating ? (
        <JobForm slug={slug} kind={kind} mode={mode} onDone={() => setCreating(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="self-start rounded-xl bg-beedero-black px-5 py-2.5 text-sm font-bold text-beedero-yellow shadow-sm hover:bg-beedero-yellow hover:text-beedero-black"
        >
          {cofounders ? "+ New co-founder role" : "+ New job"}
        </button>
      )}

      {jobs.length === 0 ? (
        <EmptyState
          title={cofounders ? "No co-founder roles yet" : "No jobs yet"}
          description={
            cofounders
              ? "Say who you're looking for. The role goes on the jobs board, where people apply."
              : "Publish your first job to start receiving applications."
          }
          tone="dark"
        />
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((job) => (
            <JobRow key={job.id} slug={slug} job={job} kind={kind} mode={mode} />
          ))}
        </div>
      )}
    </div>
  );
}
