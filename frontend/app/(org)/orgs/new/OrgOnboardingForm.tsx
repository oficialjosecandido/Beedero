"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";

import { OrgCard, orgEyebrowClass } from "@/components/org-workspace/ui";
import { GEO_FIELD_LABEL, GEO_OPTIONS, SECTOR_OPTIONS, STAGE_OPTIONS } from "@/lib/org-filters";
import { KIND_OPTIONS, kindLabel, type OrgKind } from "@/lib/org-kinds";
import { clearProfileSwitcherCache } from "@/lib/profile-switcher-client";

import { createOrganisationAction } from "./actions";

const inputClass =
  "w-full border-2 border-white/30 bg-black px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/35 focus:ring-4 focus:ring-beedero-yellow";

/** The co-founder match this organisation comes from, when it does. */
export type MatchContext = { id: number; otherName: string };

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={`${orgEyebrowClass} text-white/60`}>{label}</span>
      {children}
      {hint && !error && <span className="text-[11px] leading-4 text-white/50">{hint}</span>}
      {error && <span className="text-xs font-bold text-[#b3261e]">{error}</span>}
    </label>
  );
}

function OptionSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      <option value="">Choose…</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function StepTitle({ number, title }: { number: number; title: string }) {
  return (
    <h2 className="flex items-center gap-3 text-xl font-black tracking-[-0.03em]">
      <span className="grid size-7 place-items-center bg-beedero-yellow text-xs text-org-ink">{number}</span>
      {title}
    </h2>
  );
}

/** Startup or company. Both are free for now; the kind is what the page is. */
function KindPicker({
  value,
  onChange,
  error,
}: {
  value: OrgKind | null;
  onChange: (kind: OrgKind) => void;
  error?: string;
}) {
  return (
    <div>
      <div role="radiogroup" aria-label="What is it?" className="mt-5 grid gap-3 sm:grid-cols-2">
        {KIND_OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`flex min-w-0 flex-col items-start border-2 p-4 text-left transition ${
                selected
                  ? "border-org-ink bg-org-chip shadow-[4px_4px_0_#17191f]"
                  : "border-white/20 bg-black text-white hover:border-beedero-yellow"
              }`}
            >
              <span className="flex w-full items-center justify-between gap-3">
                <span className="text-lg font-black tracking-[-0.03em]">{option.label}</span>
                <span
                  aria-hidden
                  className={`grid size-5 shrink-0 place-items-center border-2 border-org-ink ${
                    selected ? "bg-org-ink text-white" : "bg-black"
                  }`}
                >
                  {selected && <Check size={12} strokeWidth={3} />}
                </span>
              </span>
              <span className={`${orgEyebrowClass} mt-1 ${selected ? "text-black/55" : "text-white/55"}`}>{option.short}</span>
              <span className={`mt-2 text-xs leading-5 ${selected ? "text-black/65" : "text-white/65"}`}>{option.description}</span>
              <ul className={`mt-3 space-y-1 text-xs ${selected ? "text-black/70" : "text-white/70"}`}>
                {option.points.map((point) => (
                  <li key={point} className="flex gap-2">
                    <Check size={12} strokeWidth={3} className="mt-0.5 shrink-0" aria-hidden />
                    {point}
                  </li>
                ))}
              </ul>
              <span className={`mt-4 border-t pt-3 text-sm font-black ${selected ? "border-black/15" : "border-white/15"}`}>
                Free
                <span className={`font-bold ${selected ? "text-black/55" : "text-white/55"}`}> · for now</span>
              </span>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-xs font-bold text-[#b3261e]">{error}</p>}
      <p className="mt-3 text-[11px] leading-4 text-white/55">
        A startup becomes a company once its certidão permanente is confirmed — from Verification, in the
        workspace.
      </p>
    </div>
  );
}

export function OrgOnboardingForm({
  match,
  initialKind = null,
}: {
  match: MatchContext | null;
  initialKind?: OrgKind | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);

  const [kind, setKind] = useState<OrgKind | null>(initialKind);
  const [name, setName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState("");
  const [geo, setGeo] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const busy = pending || leaving;

  function submit(event: FormEvent) {
    event.preventDefault();
    const local: Record<string, string> = {};
    if (!kind) local.kind = "Choose whether this is a startup or a company.";
    if (!name.trim()) local.name = "Give the organisation a name.";
    if (!accepted) local.accept_terms = "Tick the box to continue.";
    setErrors(local);
    if (Object.keys(local).length > 0 || !kind) return;

    startTransition(async () => {
      const result = await createOrganisationAction({
        kind,
        name: name.trim(),
        one_liner: oneLiner.trim(),
        sector,
        stage,
        geo,
        plan: "yearly",
        code: "",
        accept_terms: accepted,
        match: match?.id ?? null,
      });
      if (!result.url) {
        setErrors(result.errors);
        return;
      }
      setLeaving(true);
      if (result.next === "checkout") {
        window.location.assign(result.url);
        return;
      }
      clearProfileSwitcherCache();
      router.refresh();
      router.push(result.url);
    });
  }

  let buttonLabel = `Create ${kind ?? "organisation"}`;
  if (busy) buttonLabel = "Creating…";

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-16 pt-6 sm:px-6 lg:pt-10">
      <Link
        href={match ? "/cofounder" : "/feed"}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-black/60 transition hover:text-org-ink"
      >
        <ArrowLeft size={14} aria-hidden /> Back
      </Link>
      <p className={`${orgEyebrowClass} mt-6`}>{match ? "Start it together" : "New organisation"}</p>
      <h1 className="mt-2 max-w-2xl text-4xl font-black leading-[0.95] tracking-[-0.05em] sm:text-5xl">
        Put your startup or company on the record.
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-black/65">
        One page. The logo, the story and the team come later, from the workspace.
      </p>
      {match && (
        <p className="mt-4 max-w-xl border-2 border-org-ink bg-org-chip px-4 py-3 text-sm leading-6">
          You become the first owner and <b>{match.otherName}</b> is invited as an owner too — they
          have to accept, nobody is added to a company without saying yes.
        </p>
      )}

      <form
        onSubmit={submit}
        noValidate
        className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <OrgCard>
            <StepTitle number={1} title="What is it?" />
            <KindPicker
              value={kind}
              onChange={(value) => {
                setKind(value);
                setErrors((previous) => {
                  const next = { ...previous };
                  delete next.kind;
                  return next;
                });
              }}
              error={errors.kind}
            />
          </OrgCard>

          <OrgCard>
            <StepTitle number={2} title="The organisation" />
            <div className="mt-5 flex flex-col gap-4">
              <Field label="Name" error={errors.name}>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={200}
                  autoFocus
                  autoComplete="organization"
                  className={inputClass}
                />
              </Field>
              <Field
                label="One-liner (optional)"
                error={errors.one_liner}
                hint={`${oneLiner.length}/140 · What you do, in one sentence.`}
              >
                <input
                  value={oneLiner}
                  onChange={(event) => setOneLiner(event.target.value)}
                  maxLength={140}
                  placeholder="Credit for small shops, decided in a day."
                  className={inputClass}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Sector" error={errors.sector}>
                  <OptionSelect value={sector} onChange={setSector} options={SECTOR_OPTIONS} />
                </Field>
                <Field label="Stage" error={errors.stage}>
                  <OptionSelect value={stage} onChange={setStage} options={STAGE_OPTIONS} />
                </Field>
                <Field label={GEO_FIELD_LABEL} error={errors.geo}>
                  <OptionSelect value={geo} onChange={setGeo} options={GEO_OPTIONS} />
                </Field>
              </div>
            </div>
          </OrgCard>

          <OrgCard>
            <StepTitle number={3} title="Price" />
            <p className="mt-4 text-3xl font-black tracking-[-0.04em]">Free</p>
            <p className="mt-2 text-sm leading-6 text-white/65">
              For now. People, startups and companies — no card, and nothing to pay.
            </p>
          </OrgCard>
        </div>

        <aside className="lg:sticky lg:top-24">
          <OrgCard tone="ink">
            <p className={`${orgEyebrowClass} text-beedero-yellow`}>4 · Confirm</p>
            <dl className="mt-4 divide-y divide-white/10 text-sm">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-white/55">Organisation</dt>
                <dd className="truncate font-bold">{name.trim() || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-white/55">Type</dt>
                <dd className="font-bold">{kind ? kindLabel(kind) : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-white/55">Price</dt>
                <dd className="font-bold">Free for now</dd>
              </div>
              {match && (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-white/55">Co-founder</dt>
                  <dd className="truncate font-bold">{match.otherName}</dd>
                </div>
              )}
            </dl>

            <div className="mt-4 border-t-2 border-white/80 pt-4">
              <p className="flex items-baseline justify-between">
                <span className={`${orgEyebrowClass} text-white/70`}>Due today</span>
                <b className="text-4xl font-black tracking-[-0.04em]">€0</b>
              </p>
              <p className="mt-2 text-xs leading-5 text-white/65">
                Free for now. No card, and nothing is charged.
              </p>
            </div>

            <label className="mt-5 flex items-start gap-3 text-xs leading-5 text-white/85">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-beedero-yellow"
              />
              <span>
                I can act for this organisation, and I accept the{" "}
                <Link href="/terms#subscriptions" target="_blank" className="font-bold text-white underline">
                  Terms, including the subscription terms
                </Link>
                .
              </span>
            </label>
            {errors.accept_terms && (
              <p className="mt-2 text-xs font-bold text-beedero-yellow">{errors.accept_terms}</p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-5 min-h-12 w-full bg-beedero-yellow px-4 text-sm font-black text-org-ink transition hover:bg-white disabled:opacity-60"
            >
              {buttonLabel}
            </button>
            {errors.detail && <p className="mt-3 text-xs font-bold text-beedero-yellow">{errors.detail}</p>}
          </OrgCard>
        </aside>
      </form>
    </div>
  );
}
