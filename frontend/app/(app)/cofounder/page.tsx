import { Plus } from "lucide-react";
import Link from "next/link";

import { AppShellLayout } from "@/components/AppShellLayout";
import { CofounderTabs } from "@/components/cofounder/CofounderTabs";
import { cfButtonPrimary } from "@/components/cofounder/styles";
import { apiFetch, safeFetch } from "@/lib/api";
import type {
  BuilderCard,
  BuilderProfile,
  CofounderCandidate,
  CofounderMatch,
} from "@/lib/cofounder-options";

export const metadata = { title: "Find a co-founder" };

type Tab = "deck" | "candidates" | "matches" | "card";

function parseTab(value: string | undefined): Tab {
  if (value === "candidates" || value === "matches" || value === "card") return value;
  return "deck";
}

export default async function CofounderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;

  // Its own destination, deliberately not folded into Discover (doc §9):
  // looking for a co-founder is a different intent from browsing the network.
  const [profile, deck, candidates, matches] = await Promise.all([
    safeFetch(apiFetch<BuilderProfile>("/cofounder/profile/"), null),
    safeFetch(
      apiFetch<{ active: boolean; daily_limit: number; cards: BuilderCard[] }>("/cofounder/deck/"),
      { active: false, daily_limit: 10, cards: [] }
    ),
    safeFetch(apiFetch<{ results: CofounderCandidate[] }>("/cofounder/candidates/"), {
      results: [],
    }),
    safeFetch(apiFetch<{ results: CofounderMatch[] }>("/cofounder/matches/"), { results: [] }),
  ]);

  // Candidates / Your card stay hidden until the opportunity exists; Create
  // still opens the form via ?tab=card. Default is Discover, not the form.
  const hasOpportunity = Boolean(profile?.is_complete);
  const requested = parseTab(params.tab);
  const opportunityTabs = new Set<Tab>(["candidates", "card"]);
  const initialTab: Tab =
    opportunityTabs.has(requested) && !hasOpportunity ? "deck" : requested;

  return (
    // No right rail: this screen is one column of cards, and the design gives
    // it the width the rail would have taken.
    <AppShellLayout label="Find a co-founder" showRightColumn={false}>
      <div className="mx-auto w-full max-w-[1060px]">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-beedero-yellow">
              Better together
            </p>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
              Discover co-founder opportunities. Create yours when you&apos;re ready to match.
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
          candidates={hasOpportunity ? candidates.results : []}
          matches={matches.results}
        />
      </div>
    </AppShellLayout>
  );
}
