"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useEffect, useState, type ReactNode } from "react";

import { COUNTRIES } from "@/lib/countries";
import { useActionToast } from "@/lib/use-action-toast";
import type { OnboardingState } from "@/lib/types";

import { checkHandleAction, saveIdentityAction } from "./actions";

/**
 * The Figma's field: a black label, a bordered white box that takes the focus
 * ring as a whole (so a prefix sitting inside it looks like part of the
 * control), and helper text underneath.
 */
function Field({
  label,
  helper,
  error,
  prefix,
  children,
}: {
  label: ReactNode;
  helper?: ReactNode;
  error?: string | null;
  prefix?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-black text-beedero-black">{label}</span>
      <span
        className={`flex h-13 items-center rounded-2xl border bg-white px-4 transition focus-within:ring-4 ${
          error
            ? "border-danger-strong/50 focus-within:border-danger-strong focus-within:ring-danger-strong/15"
            : "border-black/15 focus-within:border-black focus-within:ring-beedero-yellow/35"
        }`}
      >
        {prefix && <span className="shrink-0 text-sm font-semibold text-black/40">{prefix}</span>}
        {children}
      </span>
      {error ? (
        <span role="alert" className="mt-2 block text-sm font-bold text-danger-strong">
          {error}
        </span>
      ) : (
        helper && <span className="mt-2 block text-xs leading-5 text-black/45">{helper}</span>
      )}
    </label>
  );
}

const inputClass =
  "h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-black outline-none placeholder:text-black/25 read-only:text-black/45";

/**
 * The only onboarding screen — name, handle, country, optional headline.
 *
 * The handle is shown as the address it will become (`beedero.com/p/<handle>`).
 * Whether that address is free is checked as it is typed. Once onboarding is
 * done it is locked (accounts/onboarding.py).
 */
export function IdentityForm({ state }: { state: OnboardingState }) {
  const [error, action, pending] = useActionState(saveIdentityAction, null);
  // A taken address is said under the field. Anything else stays a form error.
  const [handle, setHandle] = useState(state.handle || state.handle_suggestion);
  const [checked, setChecked] = useState<{
    handle: string;
    address: "free" | "taken" | "idle";
    detail: string | null;
  } | null>(null);

  useActionToast(error?.form ?? null, pending);

  const trimmedHandle = handle.trim();
  // "Checking" is derived from the typed value, so the effect only writes
  // state when the lookup comes back. A synchronous setState here is what
  // the lint rule rejects, and it is also a render the field does not need.
  const address =
    state.handle_locked || !trimmedHandle
      ? "idle"
      : checked?.handle === trimmedHandle
        ? checked.address
        : "checking";
  const addressDetail = checked?.handle === trimmedHandle ? checked.detail : null;

  useEffect(() => {
    if (state.handle_locked || !trimmedHandle) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      checkHandleAction(trimmedHandle).then((result) => {
        if (cancelled) return;
        if (result.available === true) {
          setChecked({ handle: trimmedHandle, address: "free", detail: null });
        } else if (result.available === false) {
          setChecked({
            handle: trimmedHandle,
            address: "taken",
            detail: result.detail ?? "That handle is taken.",
          });
        } else {
          setChecked({ handle: trimmedHandle, address: "idle", detail: null });
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedHandle, state.handle_locked]);

  const nameLocked = Boolean(state.full_name);
  // The typed check wins once it has an answer; the save error covers the
  // moment before that check has come back.
  const handleError =
    address === "taken"
      ? addressDetail || "That handle is taken."
      : address === "free" || address === "checking"
        ? null
        : error?.handle ?? null;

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
          error={handleError}
          helper={
            state.handle_locked
              ? "People may already have this link, so it stays as it is."
              : address === "free"
                ? "This address is free."
                : address === "checking"
                  ? "Checking this address…"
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

      {error?.form && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-danger-surface px-4 py-3 text-sm font-bold text-danger-strong"
        >
          {error.form}
        </p>
      )}

      <div className="mt-8 flex justify-end border-t border-black/10 pt-6">
        <button
          type="submit"
          disabled={pending || address === "taken" || address === "checking"}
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
