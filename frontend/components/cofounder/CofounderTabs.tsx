"use client";

import { Coffee, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import { BuilderProfileForm } from "@/components/cofounder/BuilderProfileForm";
import { CandidatesList } from "@/components/cofounder/CandidatesList";
import { Deck } from "@/components/cofounder/Deck";
import { MatchesList } from "@/components/cofounder/MatchesList";
import { cfButton, cfControl } from "@/components/cofounder/styles";
import {
  DECK_FILTER_KEYS,
  DECK_FILTER_LABELS,
  EMPTY_DECK_FILTERS,
  deckFilterOptions,
  matchesDeckFilters,
  type BuilderCard,
  type BuilderProfile,
  type CofounderCandidate,
  type CofounderMatch,
  type DeckFilters,
} from "@/lib/cofounder-options";

type Tab = "deck" | "candidates" | "matches" | "card";

const BASE_TABS: { key: Tab; label: string }[] = [
  { key: "deck", label: "Discover" },
  { key: "matches", label: "Matches" },
];

export function CofounderTabs({
  initialTab,
  profile,
  deck,
  dailyLimit,
  deckActive,
  candidates,
  matches,
}: {
  initialTab: Tab;
  profile: BuilderProfile | null;
  deck: BuilderCard[];
  dailyLimit: number;
  deckActive: boolean;
  candidates: CofounderCandidate[];
  matches: CofounderMatch[];
}) {
  // One opportunity per person (BuilderProfile is OneToOne). Candidates + Your
  // card only appear after they've created it — until then, Create opens the form.
  const hasOpportunity = Boolean(profile?.is_complete);
  const tabs = hasOpportunity
    ? [
        { key: "deck" as const, label: "Discover" },
        { key: "candidates" as const, label: "Candidates" },
        { key: "matches" as const, label: "Matches" },
        { key: "card" as const, label: "Your card" },
      ]
    : BASE_TABS;

  const [tab, setTab] = useState<Tab>(initialTab);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [filters, setFilters] = useState<DeckFilters>(EMPTY_DECK_FILTERS);

  // The header's Create / Edit link navigates rather than clicking a tab, and
  // this component stays mounted across that navigation — so follow the prop
  // when it changes (during render, not in an effect). Clicking a tab only
  // calls `replaceState`, which doesn't re-render the server component.
  const [lastFromUrl, setLastFromUrl] = useState(initialTab);
  if (initialTab !== lastFromUrl) {
    setLastFromUrl(initialTab);
    setTab(initialTab);
  }

  const options = useMemo(() => deckFilterOptions(deck), [deck]);
  // A select with one option filters nothing, so it isn't drawn.
  const filterKeys = DECK_FILTER_KEYS.filter((key) => options[key].length > 1);
  const narrowed = deck.filter((card) => matchesDeckFilters(card, filters)).length;
  const isNarrowed = Object.values(filters).some(Boolean);

  function selectTab(key: Tab) {
    setTab(key);
    window.history.replaceState(null, "", `/cofounder?tab=${key}`);
  }

  return (
    <>
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-beedero-yellow/30 bg-beedero-yellow/5 px-5 py-4">
        <span className="flex items-center gap-2 text-sm">
          <Coffee className="size-5 shrink-0 text-beedero-yellow" aria-hidden />
          <b>
            {deck.length} of {dailyLimit} builders drawn for you today
          </b>
        </span>
        <span className="text-xs text-slate-300">
          A new set tomorrow · A match needs both of you to say yes
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between border-b border-white/15">
        <div role="tablist" aria-label="Co-founder sections" className="flex flex-wrap">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => selectTab(item.key)}
              className={`min-h-12 border-b-2 px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beedero-yellow ${
                tab === item.key
                  ? "border-beedero-yellow text-beedero-yellow"
                  : "border-transparent text-slate-300 hover:text-white"
              }`}
            >
              {item.label}
              {item.key === "candidates" && candidates.length > 0 && ` (${candidates.length})`}
              {item.key === "matches" && matches.length > 0 && ` (${matches.length})`}
            </button>
          ))}
        </div>
        {tab === "deck" && filterKeys.length > 0 && (
          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersOpen)}
            aria-expanded={filtersOpen}
            aria-controls="cofounder-filters"
            className={cfButton}
          >
            <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
            Filters
          </button>
        )}
      </div>

      {tab === "deck" && filterKeys.length > 0 && filtersOpen && (
        <div
          id="cofounder-filters"
          className="mt-5 grid gap-3 rounded-xl border border-white/15 bg-[#171a21] p-4 sm:grid-cols-2 xl:grid-cols-5"
        >
          {filterKeys.map((key) => (
            <label key={key} className="grid min-w-0 gap-2 text-sm text-slate-300">
              {DECK_FILTER_LABELS[key]}
              <select
                className={cfControl}
                value={filters[key]}
                onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}
              >
                <option value="">All</option>
                {options[key].map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="button"
            onClick={() => setFilters(EMPTY_DECK_FILTERS)}
            className={`${cfButton} justify-self-start text-beedero-yellow`}
          >
            Clear filters
          </button>
        </div>
      )}

      {/* The design's status line. It only has something to say once the
          filters are doing something, so an unfiltered deck gets no empty
          paragraph. */}
      {tab === "deck" && isNarrowed && (
        <p role="status" className="my-4 text-sm text-beedero-yellow">
          Filtered to {narrowed} of today&apos;s {deck.length}
          {deck.length === 1 ? " builder" : " builders"}.
        </p>
      )}

      <div className="mt-5">
        {tab === "deck" && (
          <Deck
            cards={deck}
            dailyLimit={dailyLimit}
            active={deckActive}
            filters={filters}
            onClearFilters={() => setFilters(EMPTY_DECK_FILTERS)}
            onOpenCard={() => selectTab("card")}
            onMatched={() => selectTab("matches")}
          />
        )}
        {tab === "candidates" && hasOpportunity && (
          <CandidatesList candidates={candidates} onMatched={() => selectTab("matches")} />
        )}
        {tab === "matches" && <MatchesList matches={matches} />}
        {tab === "card" && (
          <BuilderProfileForm profile={profile} isCreate={!hasOpportunity} />
        )}
      </div>

      <p className="mt-7 border-t border-white/10 pt-4 text-xs leading-5 text-slate-300">
        Each person has one co-founder opportunity. It is only shown to people who are also looking,
        and turning it off takes you out of every deck immediately. Matches live in Messages.
      </p>
    </>
  );
}
