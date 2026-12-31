"use client";

import { useActionState } from "react";

import { submitVerificationAction } from "@/app/(app)/dashboard/actions";
import { kindPriceLine } from "@/lib/billing";
import type { RegistryState } from "@/lib/org-ladder";
import type { OrgKind } from "@/lib/org-kinds";
import { useActionToast } from "@/lib/use-action-toast";

const fieldClass =
  "w-full rounded-xl border border-beedero-border bg-black px-3 py-2.5 text-sm text-beedero-white outline-none transition-colors focus:border-beedero-yellow focus:ring-2 focus:ring-beedero-yellow/60";

/**
 * Rung 6 of a company's ladder: proof of existence. Any document the team
 * uploads can serve; we analyse it. For a startup it is not a rung but the
 * way it becomes a company — confirming the documents switches the kind
 * (backend orgs/kinds.py), so the card says what changes, the price
 * included.
 *
 * The owner uploads PDFs and writes what they are. Review is manual
 * (Django admin, credibility app). Once analysis finishes, the files are
 * deleted from private storage.
 */
export function CompanyRegistryCard({
  slug,
  rung,
  kind = "company",
  name = "",
}: {
  slug: string;
  rung: RegistryState;
  kind?: OrgKind;
  name?: string;
}) {
  const [error, formAction, pending] = useActionState(submitVerificationAction, null);
  useActionToast(error, pending, { successMessage: "Sent for review." });
  const showForm = !rung.pending && (!rung.done || Boolean(rung.warning));
  const startup = kind === "startup";

  return (
    <section
      aria-labelledby="registry-title"
      className="rounded-2xl border-2 border-beedero-border bg-beedero-black p-6 text-beedero-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="registry-title" className="font-extrabold text-beedero-white">
          {startup ? "Incorporated now?" : "Proof of existence"}
        </h3>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
            rung.done
              ? "bg-emerald-100 text-emerald-900"
              : rung.pending
                ? "bg-zinc-900 text-white"
                : "bg-white/10 text-white/70"
          }`}
        >
          {rung.done ? "Confirmed" : rung.pending ? "In review" : "Not sent"}
        </span>
      </div>

      <p className="mt-1.5 text-sm text-white/70">
        {rung.done
          ? rung.detail
          : startup
            ? `Once ${name || "the startup"} is a registered company, upload any document that proves it exists, and say what it is.`
            : "Upload any document that proves the organisation exists, and say what it is."}
      </p>
      {!rung.done && (
        <p className="mt-2 text-sm text-white/70">
          Once you upload them, the documents are analysed. When the analysis is finished, they are
          removed from our database.
        </p>
      )}
      {startup && !rung.done && (
        <p className="mt-2 text-sm text-white/70">
          When we confirm it, {name || "the startup"} becomes a company: proof of existence joins your ladder, and
          Seed and Series A rounds, stock options and recorded investments open. The plan moves to the company
          price, {kindPriceLine("company")} — you hear about it at least 30 days before paying more.
        </p>
      )}
      {rung.pending && (
        <p className="mt-2 text-sm text-white/70">
          We&apos;re analysing the documents. The owners get an email as soon as it&apos;s decided.
          When the analysis is finished, the documents are removed from our database.
        </p>
      )}
      {rung.warning && <p className="mt-2 text-sm font-semibold text-danger">{rung.warning}</p>}

      {showForm && (
        <form action={formAction} className="mt-4 grid gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="type" value="company_registry" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-white/80">Company NIF</span>
              <input
                name="nif"
                required
                inputMode="numeric"
                pattern="\d{9}"
                maxLength={9}
                placeholder="501234567"
                autoComplete="off"
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-white/80">Documents</span>
              <input
                name="document"
                type="file"
                accept="application/pdf"
                multiple
                required
                className={fieldClass}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-white/80">What are you uploading?</span>
            <textarea
              name="description"
              required
              maxLength={500}
              rows={3}
              placeholder="For example: a commercial registry extract, the articles of association, or a tax document."
              className={fieldClass}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-white/55">
              PDF only, up to 5 files, 10MB each. A check counts for a year, so this step asks
              again before it runs out.
            </p>
            <button
              type="submit"
              disabled={pending}
              className="min-h-11 rounded-xl bg-beedero-yellow px-4 text-sm font-bold text-beedero-black transition hover:bg-white disabled:opacity-60"
            >
              {pending ? "Sending…" : "Send for review"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
