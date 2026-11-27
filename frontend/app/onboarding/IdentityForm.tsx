"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useState, type ReactNode } from "react";

import { COUNTRIES } from "@/lib/countries";
import { useActionToast } from "@/lib/use-action-toast";
import type { OnboardingState } from "@/lib/types";

import { saveIdentityAction } from "./actions";

/**
 * The Figma's field: a black label, a bordered white box that takes the focus
 * ring as a whole (so a prefix sitting inside it looks like part of the
 * control), and helper text underneath.
 */
function Field({
  label,
  helper,
  prefix,
  children,
}: {
  label: ReactNode;
  helper?: ReactNode;
  prefix?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-black text-beedero-black">{label}</span>
      <span className="flex h-13 items-center rounded-2xl border border-black/15 bg-white px-4 transition focus-within:border-black focus-within:ring-4 focus-within:ring-beedero-yellow/35">
        {prefix && <span className="shrink-0 text-sm font-semibold text-black/40">{prefix}</span>}
        {children}
      </span>
      {helper && <span className="mt-2 block text-xs leading-5 text-black/45">{helper}</span>}
    </label>
  );
}

const inputClass =
  "h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-black outline-none placeholder:text-black/25 read-only:text-black/45";

/**
 * The only onboarding screen — name, handle, city, country, optional headline.
 *
 * The handle is shown as the address it will become (`beedero.com/p/<handle>`).
 * Once onboarding is done it is locked (accounts/onboarding.py).
 */
export function IdentityForm({ state }: { state: OnboardingState }) {
  const [error, action, pending] = useActionState(saveIdentityAction, null);
  const [handle, setHandle] = useState(state.handle || state.handle_suggestion);

  useActionToast(error, pending);

  const nameLocked = Boolean(state.full_name);

  return (
    <form action={action}>
      <div className="grid gap-5">
        <Field
          label="Your name"
          helper={
            nameLocked
              ? "Your name is what confirmed roles and verifications were issued against, so it can’t be changed here."
              : undefined
          }
        >
          <input
            name="full_name"
            defaultValue={state.full_name}
            required
            maxLength={200}
            readOnly={nameLocked}
            autoComplete="name"
            placeholder="e.g. Joana Martins"
            className={inputClass}
          />
        </Field>

        <Field
          label="Public address"
          prefix="beedero.com/p/"
          helper={
            state.handle_locked
              ? "People may already have this link, so it stays as it is."
              : "Lowercase letters and numbers only. This is the last time you can change it."
          }
        >
          <input
            name="handle"
            value={handle}
            // Narrower than the Figma's, which also allowed hyphens: the
            // backend's rule is ^[a-z0-9]{1,50}$ (beedero/handles.py), so
            // anything else is stripped as it is typed rather than rejected
            // after a round trip.
            onChange={(event) =>
              setHandle(event.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))
            }
            readOnly={state.handle_locked}
            maxLength={50}
            inputMode="text"
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            placeholder="joanamartins"
            className={inputClass}
          />
        </Field>

        <Field
          label="Your city"
          // §6.1: "Declarada no onboarding, nunca deduzida do IP."
          helper="Used for local filters and discovery. We never guess it from your connection."
        >
          <input
            name="city"
            defaultValue={state.city}
            required
            maxLength={80}
            placeholder="Lisboa"
            autoComplete="address-level2"
            className={inputClass}
          />
        </Field>

        <Field label="Your country" helper="Shown on your public profile and needed to post.">
          <select
            name="country"
            required
            defaultValue={state.country ?? ""}
            className={`${inputClass} cursor-pointer`}
          >
            <option value="" disabled>
              Select a country
            </option>
            {COUNTRIES.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label={
            <>
              One line about you <span className="font-semibold text-black/40">(optional)</span>
            </>
          }
        >
          <input
            name="headline"
            defaultValue={state.headline}
            maxLength={200}
            placeholder="Backend engineer, ex-WaveRent"
            className={inputClass}
          />
        </Field>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-danger-surface px-4 py-3 text-sm font-bold text-danger-strong"
        >
          {error}
        </p>
      )}

      <div className="mt-8 flex justify-end border-t border-black/10 pt-6">
        <button
          type="submit"
          disabled={pending}
          className="group flex items-center gap-3 rounded-full bg-beedero-black py-3 pl-6 pr-3 text-sm font-black text-white transition hover:bg-[#292b27] focus:outline-none focus:ring-4 focus:ring-beedero-yellow disabled:opacity-60"
        >
          {pending ? "Creating your profile…" : "Create my profile"}
          <span className="grid size-8 place-items-center rounded-full bg-beedero-yellow text-beedero-black transition group-hover:translate-x-0.5">
            <ArrowRight size={16} strokeWidth={2.5} aria-hidden />
          </span>
        </button>
      </div>
    </form>
  );
}
