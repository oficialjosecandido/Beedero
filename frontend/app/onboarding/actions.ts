"use server";

import { redirect } from "next/navigation";

import { ApiError, apiFetch } from "@/lib/api";
import { firstScreenUrl } from "@/lib/onboarding";
import type { OnboardingState } from "@/lib/types";

function message(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const body = err.body as Record<string, unknown> | null;
    for (const value of Object.values(body ?? {})) {
      if (typeof value === "string") return value;
      if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    }
    return fallback;
  }
  throw err;
}

/**
 * The only onboarding screen — name, handle, city, optional headline.
 *
 * After identity we mark the flow complete and land on the first screen
 * (explore / feed when no intent was chosen).
 */
export async function saveIdentityAction(_prev: string | null, formData: FormData) {
  try {
    await apiFetch("/onboarding/", {
      method: "POST",
      body: {
        step: "identity",
        full_name: String(formData.get("full_name") ?? "").trim(),
        handle: String(formData.get("handle") ?? "").trim(),
        city: String(formData.get("city") ?? "").trim(),
        headline: String(formData.get("headline") ?? "").trim(),
      },
    });
  } catch (err) {
    return message(err, "Could not save this.");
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
  if (!state.can_connect) redirect("/profile");
  redirect(firstScreenUrl(state.primary_intent, state.city));
}
