import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ApiError, apiFetch } from "@/lib/api";
import { noIndexMetadata, pageMetadata } from "@/lib/site-metadata";
import type { OnboardingState } from "@/lib/types";

import { IdentityForm } from "./IdentityForm";

/**
 * Account setup is a single screen: name, handle, city, optional headline.
 * Older multi-step URLs (?step=intents|experience|suggestions) redirect here.
 *
 * The layout is the Figma's split screen — dark panel with the display line on
 * the left, the form on the right — so it reads as its own moment rather than
 * as another page of the app.
 */

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Set up your profile",
    description: "Your name, public address, and the city you work from.",
    path: "/onboarding",
  }),
  ...noIndexMetadata,
};

/** The hexagonal "B". `clip-path` rather than an SVG so it scales with the
 *  type around it, same as the verification seal in the app shell. */
function Mark() {
  return (
    <span
      aria-hidden
      className="grid size-9 place-items-center bg-beedero-yellow text-sm font-black text-beedero-black [clip-path:polygon(25%_6%,75%_6%,100%_50%,75%_94%,25%_94%,0_50%)]"
    >
      B
    </span>
  );
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const step = (await searchParams).step;
  if (step && step !== "identity") {
    redirect("/onboarding");
  }

  let state: OnboardingState;
  try {
    state = await apiFetch<OnboardingState>("/onboarding/");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect("/login?next=/onboarding");
    throw err;
  }

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1e9] text-beedero-black selection:bg-beedero-yellow">
      <div className="grid flex-1 lg:grid-cols-[minmax(320px,38%)_1fr]">
        <aside className="relative hidden overflow-hidden bg-[#0a0b09] px-8 py-8 text-white lg:flex lg:flex-col xl:px-12 xl:py-10">
          <div
            aria-hidden
            className="absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_1px_1px,rgba(249,222,74,.22)_1px,transparent_0)] [background-size:28px_28px]"
          />
          <div
            aria-hidden
            className="absolute -bottom-44 -right-44 size-[32rem] rounded-full bg-beedero-yellow/20 blur-[90px]"
          />
          <Link href="/" className="relative flex items-center gap-3">
            <Mark />
            <span className="font-serif text-lg font-black uppercase tracking-[-0.07em]">
              Beedero
            </span>
          </Link>

          {/* Display type, not a heading: this panel is hidden below `lg`, so
              making it the h1 would leave the phone layout with no h1 at all.
              The form column carries the heading at every width instead. */}
          <div className="relative my-auto max-w-lg py-16">
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-beedero-yellow">
              Your professional record
            </p>
            <p className="mt-6 font-serif text-[clamp(3.5rem,5.7vw,6.5rem)] font-black uppercase leading-[0.82] tracking-[-0.075em]">
              Make your
              <br />
              next move
              <br />
              <span className="text-beedero-yellow">visible.</span>
            </p>
            <p className="mt-8 max-w-sm text-sm leading-6 text-white/55">
              A profile built for context, credibility and the people who can move your work
              forward.
            </p>
          </div>

          <p className="relative border-t border-white/15 pt-6 text-[10px] font-black uppercase tracking-[0.16em] text-white/40">
            One simple step to join
          </p>
        </aside>

        <section className="flex flex-col">
          <header className="flex items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <Mark />
              <span className="font-serif text-base font-black uppercase tracking-[-0.07em]">
                Beedero
              </span>
            </Link>
            <p className="hidden text-xs font-bold text-black/40 lg:block">Create your account</p>
            <Link
              href="/"
              className="text-xs font-black uppercase tracking-[0.08em] text-black/50 transition hover:text-black"
            >
              Back
            </Link>
          </header>

          <div className="mx-auto flex w-full max-w-[690px] flex-1 flex-col justify-center px-5 pb-12 pt-5 sm:px-8 lg:px-12 lg:py-16">
            <div className="mb-8">
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-black/45">
                Join Beedero
              </p>
              <h1 className="mt-4 font-serif text-[clamp(2.6rem,6vw,4.5rem)] font-black leading-[0.9] tracking-[-0.065em]">
                Start with you.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-black/55 sm:text-base">
                Just the essentials to create your place in the network.
              </p>
            </div>

            <IdentityForm state={state} />
          </div>
        </section>
      </div>
    </main>
  );
}
