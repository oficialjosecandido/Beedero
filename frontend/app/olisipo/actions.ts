"use server";

import { redirect } from "next/navigation";

import { ApiError, publicPost } from "@/lib/api";
import {
  authErrorMessage,
  isFirebaseAuthConfigured,
  looksLikeEmail,
  randomState,
} from "@/lib/firebase-auth";
import { sendSignInLink } from "@/lib/signin-link";
import { getAccessToken, getRefreshToken, setPendingLink, clearPendingConfirmation } from "@/lib/session";

export type OlisipoApplyState =
  | { error: string }
  | { sent: string }
  | { applied: true }
  | null;

function firstError(body: unknown, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  for (const value of Object.values(record)) {
    if (typeof value === "string") return value;
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  }
  return fallback;
}

export async function applyToOlisipoAction(
  _prev: OlisipoApplyState,
  formData: FormData
): Promise<OlisipoApplyState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const company = String(formData.get("company") ?? "").trim();
  const linkedinUrl = String(formData.get("linkedin_url") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (fullName.length < 2) return { error: "Enter your full name." };
  if (!looksLikeEmail(email)) return { error: "Enter a valid email address." };
  if (!company) return { error: "Enter your company or startup." };
  if (note.length < 20) {
    return { error: "Tell us a little more about what you would bring, and what you hope to get." };
  }

  try {
    await publicPost("/club/olisipo/apply/", {
      full_name: fullName,
      email,
      company,
      linkedin_url: linkedinUrl,
      note,
    });
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) {
      return { error: firstError(err.body, "Could not send your application. Try again.") };
    }
    return { error: "Could not send your application. Try again in a moment." };
  }

  const alreadySignedIn = Boolean((await getAccessToken()) || (await getRefreshToken()));
  if (alreadySignedIn) {
    redirect("/olisipo?applied=1");
  }

  if (!isFirebaseAuthConfigured()) {
    return { applied: true };
  }

  const state = randomState();
  try {
    await sendSignInLink(email, state, "/olisipo?applied=1", "club:olisipo");
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "unconfigured";
    return {
      error: `Your application is in. ${authErrorMessage(code)} You can finish your Beedero profile from Join.`,
    };
  }

  await setPendingLink(email, state);
  await clearPendingConfirmation();
  return { sent: email };
}
