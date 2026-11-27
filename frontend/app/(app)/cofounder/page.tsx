import { Plus } from "lucide-react";
import Link from "next/link";

import { AppShellLayout } from "@/components/AppShellLayout";
import { CofounderTabs } from "@/components/cofounder/CofounderTabs";
import { cfButtonPrimary } from "@/components/cofounder/styles";
import { apiFetch, safeFetch } from "@/lib/api";
import type {
  BuilderCard,
  BuilderProfile,
  CofounderMatch,
  CofounderStatus,
} from "@/lib/cofounder-options";

export const metadata = { title: "Find a co-founder" };

type Tab = "deck" | "matches" | "card";

function parseTab(value: string | undefined): Tab {
  return value === "matches" || value === "card" ? value : "deck";
}

export default async function CofounderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;

  // Its own destination, deliberately not folded into Discover (doc §9):
  // looking for a co-founder is a different intent from browsing the network.
  const [profile, deck, matches, status] = await Promise.all([
    safeFetch(apiFetch<BuilderProfile>("/cofounder/profile/"), null),
    safeFetch(
      apiFetch<{ active: boolean; daily_limit: number; cards: BuilderCard[] }>("/cofounder/deck/"),
      { active: false, daily_limit: 10, cards: [] }
    ),
    safeFetch(apiFetch<{ results: CofounderMatch[] }>("/cofounder/matches/"), { results: [] }),
    safeFetch(apiFetch<CofounderStatus>("/cofounder/status/"), null),
  ]);

  // "Your card" stays hidden until the opportunity exists; Create still opens
  // the form via ?tab=card. Default is Discover, not the form.
  const hasOpportunity = Boolean(profile?.is_complete);
  const requested = parseTab(params.tab);
  const initialTab: Tab =
    requested === "card" || hasOpportunity ? requested : "deck";

  return (
    // No right rail: this screen is one column of cards, and the design gives
    // it the width the rail would have taken.
    <AppShellLayout label="Find a co-founder" showRightColumn={false}>
      <div className="mx-auto w-full max-w-[1060px]">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-beedero-yellow">
          Better together
        </p>
        <header className="mt-3 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Find a Co-Founder<span className="text-beedero-yellow">.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
              Find the person who complements the way you build. One opportunity per person.
            </p>
          </div>
          <Link href="/cofounder?tab=card" className={cfButtonPrimary}>
            {!hasOpportunity && <Plus className="size-4 shrink-0" aria-hidden />}
            {hasOpportunity ? "Edit your opportunity" : "Create your co-founder opportunity"}
          </Link>
        </header>

        <CofounderTabs
          initialTab={initialTab}
          profile={profile}
          deck={deck.cards}
          dailyLimit={deck.daily_limit}
          deckActive={deck.active}
          matches={matches.results}
          status={status}
        />
      </div>
    </AppShellLayout>
  );
}
