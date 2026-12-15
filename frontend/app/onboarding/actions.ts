"use server";

import { redirect } from "next/navigation";

import { ApiError, apiFetch } from "@/lib/api";
import { fieldErrors } from "@/lib/billing-errors";
import { firstScreenUrl } from "@/lib/onboarding";
import type { OnboardingState } from "@/lib/types";

export type IdentityFormError = { handle?: string; form?: string };

function failure(err: unknown): IdentityFormError {
  if (!(err instanceof ApiError)) throw err;
  const errors = fieldErrors(err);
  if (errors.handle) return { handle: errors.handle };
  return { form: errors.detail ?? "Could not save this." };
}

export type HandleCheck = { available: boolean | null; detail?: string };

/** Asked while the address is typed, so a taken one is refused before submit. */
export async function checkHandleAction(handle: string): Promise<HandleCheck> {
  try {
    return await apiFetch<HandleCheck>(
      `/onboarding/handle/?handle=${encodeURIComponent(handle)}`
    );
  } catch {
    return { available: null };
  }
}

/**
 * The only onboarding screen — name, handle, country, optional headline.
 *
 * After identity we mark the flow complete and land on the feed / first screen.
 * Connect still needs the full ladder; Discover only needs a name + handle.
 */
export async function saveIdentityAction(
  _prev: IdentityFormError | null,
  formData: FormData
): Promise<IdentityFormError | null> {
  try {
    await apiFetch("/onboarding/", {
      method: "POST",
      body: {
        step: "identity",
        full_name: String(formData.get("full_name") ?? "").trim(),
        handle: String(formData.get("handle") ?? "").trim(),
        country: String(formData.get("country") ?? "").trim(),
        headline: String(formData.get("headline") ?? "").trim(),
      },
    });
  } catch (err) {
    return failure(err);
  }

  let state: OnboardingState;
  try {
    state = await apiFetch<OnboardingState>("/onboarding/", {
      method: "POST",
      body: { step: "complete" },
    });
  } catch (err) {
    if (err instanceof ApiError) redirect("/feed");
    throw err;
  }
  redirect(firstScreenUrl(state.primary_intent, state.city));
}
