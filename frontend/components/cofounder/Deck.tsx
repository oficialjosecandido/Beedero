"use client";

import { Check, Eye, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { recordInterestAction } from "@/app/(app)/cofounder/actions";
import { BuilderCardView, ProfileDetails } from "@/components/cofounder/BuilderCardView";
import { MatchCelebration } from "@/components/cofounder/MatchCelebration";
import { Modal } from "@/components/cofounder/Modal";
import { SafetyMenu } from "@/components/cofounder/SafetyMenu";
import {
  cfButton,
  cfButtonPrimary,
  cfEmpty,
  cfPill,
  cfPillPrimary,
} from "@/components/cofounder/styles";
import {
  matchesDeckFilters,
  type BuilderCard,
  type CofounderMatch,
  type DeckFilters,
} from "@/lib/cofounder-options";

/** One card at a time, with two named buttons. No swipe, no drag, no
 * counter ticking down, no undo-by-shaking (doc §5) — the point is that
 * deciding to build a company with someone deserves a moment's thought. */
export function Deck({
  cards,
  dailyLimit,
  active,
  filters,
  onClearFilters,
  onOpenCard,
  onMatched,
}: {
  cards: BuilderCard[];
  dailyLimit: number;
  active: boolean;
  filters: DeckFilters;
  onClearFilters: () => void;
  onOpenCard: () => void;
  onMatched: () => void;
}) {
  // Decided-on ids rather than an index: the filter row can change which card
  // is next at any moment, and the server drops a decided card from tomorrow's
  // draw anyway.
  const [decided, setDecided] = useState<number[]>([]);
  const [match, setMatch] = useState<CofounderMatch | null>(null);
  const [preview, setPreview] = useState<BuilderCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!active) {
    return (
      <div className={cfEmpty}>
        <h2 className="text-xl font-bold">You haven&apos;t opted in yet</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">
          Nobody sees you here until you turn this on, and you can turn it off at any time. Your
          builder card is separate from your public profile.
        </p>
        <button type="button" onClick={onOpenCard} className={`${cfButtonPrimary} mt-5`}>
          Create your co-founder opportunity
        </button>
      </div>
    );
  }

  const remaining = cards.filter(
    (card) => !decided.includes(card.id) && matchesDeckFilters(card, filters),
  );
  const current = remaining[0];
  const narrowed = Object.values(filters).some(Boolean);

  function decide(liked: boolean) {
    if (!current || pending) return;
    startTransition(async () => {
      setError(null);
      const result = await recordInterestAction(current.id, liked);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      if (result.matched && result.match) setMatch(result.match);
      setDecided((value) => [...value, current.id]);
    });
  }

  const celebration = match && (
    <MatchCelebration
      match={match}
      onClose={() => setMatch(null)}
      onSeeMatches={() => {
        setMatch(null);
        onMatched();
      }}
    />
  );

  const dialog = preview && (
    <Modal title={preview.name} close={() => setPreview(null)}>
      <ProfileDetails card={preview} />
      <p className="mt-6 text-sm text-slate-300">
        Viewing this profile does not say yes or no. Close this window whenever you&apos;re ready.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={() => setPreview(null)} className={cfButton}>
          Back to discovery
        </button>
        {preview.handle && (
          <Link href={`/p/${preview.handle}`} className={cfButton}>
            Their public profile
          </Link>
        )}
      </div>
    </Modal>
  );

  if (!current) {
    return (
      <>
        {celebration}
        {dialog}
        <div className={cfEmpty}>
          {narrowed ? (
            <>
              <h2 className="text-xl font-bold">No more profiles with these filters.</h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">
                Clear them to see the rest of today&apos;s deck. A pass is already recorded, so
                those cards don&apos;t come back.
              </p>
              <button type="button" onClick={onClearFilters} className={`${cfButton} mt-5`}>
                Clear filters
              </button>
            </>
          ) : cards.length === 0 ? (
            <>
              <h2 className="text-xl font-bold">No builders for you today</h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">
                The deck is drawn from people whose strengths fit yours and who are looking for what
                you bring. Widen what you&apos;re looking for, or come back tomorrow.
              </p>
              <button type="button" onClick={onOpenCard} className={`${cfButton} mt-5`}>
                Edit your opportunity
              </button>
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold">That&apos;s everyone for today</h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">
                You went through all {cards.length} of today&apos;s builders. A new set is drawn
                tomorrow — {dailyLimit} at most, chosen rather than endless.
              </p>
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      {celebration}
      {dialog}

      <div className="mb-3 flex justify-between text-xs text-slate-300">
        <span>Your next potential partner</span>
        <span>
          {remaining.length} {remaining.length === 1 ? "profile" : "profiles"} left today
        </span>
      </div>

      <BuilderCardView
        card={current}
        footer={
          <button
            type="button"
            onClick={() => setPreview(current)}
            className={`${cfButton} w-full`}
          >
            <Eye className="size-4 shrink-0" aria-hidden />
            View profile
          </button>
        }
      />

      {error && <p className="mt-4 text-sm text-danger-bright">{error}</p>}

      <div className="my-5 flex justify-center gap-4">
        <button
          type="button"
          disabled={pending}
          onClick={() => decide(false)}
          className={cfPill}
        >
          <X className="size-5 shrink-0" aria-hidden />
          Pass
        </button>
        {/* "Interested", not the design's "Accept": saying yes here starts
            nothing on its own. Only a mutual yes opens a conversation. */}
        <button
          type="button"
          disabled={pending}
          onClick={() => decide(true)}
          className={cfPillPrimary}
        >
          <Check className="size-5 shrink-0" aria-hidden />
          {pending ? "Saving…" : "Interested"}
        </button>
      </div>

      <p className="text-xs leading-5 text-slate-300">
        They&apos;re only told if you both say yes. A pass is private, and nothing is sent either
        way until there&apos;s a match.
      </p>

      <div className="mt-4">
        <SafetyMenu
          key={current.id}
          userId={current.id}
          name={current.name}
          onBlocked={() => setDecided((value) => [...value, current.id])}
        />
      </div>
    </div>
  );
}
