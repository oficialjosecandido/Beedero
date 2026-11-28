"use client";

import { useActionState, useState } from "react";

import { updateBuilderProfileAction } from "@/app/(app)/cofounder/actions";
import { cfButtonPrimary, cfControl } from "@/components/cofounder/styles";
import {
  COMMITMENT_OPTIONS,
  STRENGTH_OPTIONS,
  type BuilderProfile,
} from "@/lib/cofounder-options";
import { useActionToast } from "@/lib/use-action-toast";

const IDEA_MAX_LENGTH = 1000;

const fieldsetClass = "rounded-xl border border-white/15 p-4";
const legendClass = "px-1 text-sm font-bold";
const hintClass = "mt-1 text-xs text-slate-300";
const checkRowClass =
  "flex cursor-pointer items-start gap-3 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-3 transition-colors has-[:checked]:border-beedero-yellow/40 has-[:checked]:bg-beedero-yellow/10";
const boxClass = "mt-0.5 size-4 shrink-0 rounded accent-beedero-yellow";

function OptionFieldset({
  legend,
  hint,
  name,
  type,
  options,
  selected,
}: {
  legend: string;
  hint?: string;
  name: string;
  type: "radio" | "checkbox";
  options: readonly { value: string; label: string; description?: string }[];
  selected: string[];
}) {
  return (
    <fieldset className={fieldsetClass}>
      <legend className={legendClass}>{legend}</legend>
      {hint && <p className={hintClass}>{hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            title={option.description}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs font-bold transition-colors has-[:checked]:border-beedero-yellow has-[:checked]:bg-beedero-yellow/15"
          >
            <input
              type={type}
              name={name}
              value={option.value}
              defaultChecked={selected.includes(option.value)}
              className="accent-beedero-yellow"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function BuilderProfileForm({
  profile,
  isCreate = false,
}: {
  profile: BuilderProfile | null;
  /** First-time setup — each person gets one opportunity, then edits it. */
  isCreate?: boolean;
}) {
  const [error, formAction, pending] = useActionState(updateBuilderProfileAction, null);
  useActionToast(error, pending, {
    successMessage: isCreate ? "Co-founder opportunity created." : "Opportunity updated.",
  });

  const [isActive, setIsActive] = useState(Boolean(profile?.is_active));

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-2xl border border-white/15 bg-[#191c23]"
    >
      <div className="border-b border-white/10 bg-beedero-yellow/10 px-6 py-5">
        <h2 className="text-xl font-black tracking-[-0.02em]">
          {isCreate ? "Create your co-founder opportunity" : "Your co-founder opportunity"}
        </h2>
        <p className="mt-1 max-w-xl text-sm leading-6 text-slate-300">
          {isCreate
            ? "You can create one opportunity. Separate from your public profile, and only shown to people who are also looking."
            : "You already have your one opportunity — edit it any time. Turning it off takes you out of every deck immediately."}
        </p>
      </div>

      <div className="flex flex-col gap-6 px-6 py-6">
        <label className={checkRowClass}>
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className={boxClass}
          />
          <span className="min-w-0">
            <span className="block text-sm font-bold">I&apos;m looking for a co-founder</span>
            <span className="block text-xs text-slate-300">
              Turn this off any time — your card disappears from everyone&apos;s deck immediately.
            </span>
          </span>
        </label>

        <OptionFieldset
          legend="What you bring"
          hint="Pick everything you'd be hired for."
          name="strengths"
          type="checkbox"
          options={STRENGTH_OPTIONS}
          selected={profile?.strengths ?? []}
        />

        <OptionFieldset
          legend="What you're looking for"
          hint="You'll only see builders who bring one of these and are looking for what you bring."
          name="looking_for"
          type="checkbox"
          options={STRENGTH_OPTIONS}
          selected={profile?.looking_for ?? []}
        />

        <OptionFieldset
          legend="How much time you can give"
          name="commitment"
          type="radio"
          options={COMMITMENT_OPTIONS}
          selected={profile?.commitment ? [profile.commitment] : []}
        />

        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Describe your idea
          <textarea
            name="idea_pitch"
            rows={5}
            maxLength={IDEA_MAX_LENGTH}
            defaultValue={profile?.idea_pitch ?? ""}
            placeholder="What you're building, who it's for, and why it matters."
            className={cfControl}
          />
        </label>
      </div>

      <div className="border-t border-white/10 bg-white/[0.02] px-6 py-4">
        <button
          type="submit"
          disabled={pending}
          className={`${cfButtonPrimary} w-full sm:w-auto sm:min-w-[10rem]`}
        >
          {pending
            ? "Saving..."
            : isCreate
              ? "Create opportunity"
              : "Save opportunity"}
        </button>
      </div>
    </form>
  );
}
