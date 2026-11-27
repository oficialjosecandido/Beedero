/**
 * The class strings the Figma's co-founder screen reuses for every control it
 * draws. Rounder and taller than the app shell's square chrome
 * (components/app-shell/ui.tsx) — this screen is the one the design draws that
 * way, so the classes live here rather than in the shared kit.
 *
 * The shape is kept apart from the colours so a variant can set its own border
 * without two `border-*` utilities landing on the same element, where which one
 * wins depends on the generated CSS order rather than on this string.
 */

const shape =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beedero-yellow disabled:cursor-not-allowed disabled:opacity-50";

export const cfControl =
  "min-h-11 w-full rounded-lg border border-white/20 bg-[#1b1e25] px-3 py-2 text-sm text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beedero-yellow";

export const cfButton = `${shape} border-white/20 hover:border-beedero-yellow`;

/** The accent button: same shape, filled. */
export const cfButtonPrimary = `${shape} border-beedero-yellow bg-beedero-yellow text-beedero-black hover:border-white hover:bg-white`;

/** Same shape again, outlined in the accent — a step below the filled one. */
export const cfButtonAccent = `${shape} border-beedero-yellow text-beedero-yellow hover:bg-beedero-yellow/10`;

const pill =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-full border px-8 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beedero-yellow disabled:cursor-not-allowed disabled:opacity-50";

/** Pass / Interested: the deck's two decisions, drawn large and round because
 *  they are the only two things to do on that screen. */
export const cfPill = `${pill} border-white/20 hover:border-beedero-yellow`;
export const cfPillPrimary = `${pill} border-beedero-yellow bg-beedero-yellow text-beedero-black hover:border-white hover:bg-white`;

/** "Nothing here" panel, dashed as the design draws it. */
export const cfEmpty = "rounded-xl border border-dashed border-white/20 p-10 text-center";
