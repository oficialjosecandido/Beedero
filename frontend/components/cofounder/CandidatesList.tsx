"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { recordInterestAction } from "@/app/(app)/cofounder/actions";
import { BuilderCardView } from "@/components/cofounder/BuilderCardView";
import { cfButton, cfButtonPrimary, cfEmpty, cfPill, cfPillPrimary } from "@/components/cofounder/styles";
import {
  commitmentLabel,
  strengthLabel,
  type CofounderCandidate,
} from "@/lib/cofounder-options";

function CandidateRow({
  candidate,
  onResolved,
  onMatched,
}: {
  candidate: CofounderCandidate;
  onResolved: (id: number) => void;
  onMatched: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const card = candidate.other;
  const strength = (card.strength_labels?.length
    ? card.strength_labels
    : (card.strengths ?? []).map(strengthLabel)
  ).join(" · ");

  function decide(liked: boolean) {
    startTransition(async () => {
      setError(null);
      const result = await recordInterestAction(card.id, liked);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      onResolved(candidate.id);
      if (result.matched) onMatched();
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#191c23] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {card.profile_picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              loading="lazy"
              src={card.profile_picture}
              alt=""
              className="size-11 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-slate-200">
              {card.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold">{card.name}</p>
              {card.is_verified && (
                <span className="rounded-full bg-beedero-yellow px-2 py-0.5 text-[10px] font-bold text-beedero-black">
                  Verified
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300">
              {[strength, card.commitment_label || commitmentLabel(card.commitment)]
                .filter(Boolean)
                .join(" · ")}
              {" · interested "}
              {new Date(candidate.interested_at).toLocaleDateString()}
            </p>
          </div>
        </div>

        <button type="button" onClick={() => setExpanded((value) => !value)} className={cfButton}>
          {expanded ? "Hide card" : "View card"}
        </button>
      </div>

      {expanded && <BuilderCardView card={card} />}

      {error && <p className="text-xs text-danger-bright">{error}</p>}

      <div className="flex flex-wrap justify-center gap-3 border-t border-white/10 pt-4">
        <button
          type="button"
          disabled={pending}
          onClick={() => decide(false)}
          className={cfPill}
        >
          <X className="size-5 shrink-0" aria-hidden />
          Pass
        </button>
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
    </li>
  );
}

export function CandidatesList({
  candidates,
  onMatched,
}: {
  candidates: CofounderCandidate[];
  onMatched: () => void;
}) {
  const [items, setItems] = useState(candidates);

  if (items.length === 0) {
    return (
      <div className={cfEmpty}>
        <h2 className="text-xl font-bold">No candidates yet</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-300">
          When someone says Interested on your opportunity, they show up here. Say yes back to
          match — or pass privately.
        </p>
        <Link href="/cofounder?tab=deck" className={`${cfButtonPrimary} mt-5`}>
          Discover builders
        </Link>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-4">
      {items.map((candidate) => (
        <CandidateRow
          key={candidate.id}
          candidate={candidate}
          onResolved={(id) => setItems((value) => value.filter((item) => item.id !== id))}
          onMatched={onMatched}
        />
      ))}
    </ul>
  );
}
