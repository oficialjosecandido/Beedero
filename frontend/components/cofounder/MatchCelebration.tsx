"use client";

import Link from "next/link";

import { Modal } from "@/components/cofounder/Modal";
import { cfButton, cfButtonPrimary } from "@/components/cofounder/styles";
import type { CofounderMatch } from "@/lib/cofounder-options";

/** Doc §9: celebrate the match, but moderately — no confetti cannon, no
 * sound. Two people agreeing to talk is worth marking; it isn't a jackpot. */
export function MatchCelebration({
  match,
  onClose,
  onSeeMatches,
}: {
  match: CofounderMatch;
  onClose: () => void;
  onSeeMatches: () => void;
}) {
  return (
    <Modal
      size="md"
      eyebrow="Mutual interest"
      title={`You and ${match.other.name} both said yes`}
      close={onClose}
    >
      <p className="text-sm leading-6 text-slate-300">
        Your conversation is open. Most co-founder pairs that work out met in person early — so say
        hello, then find a time.
      </p>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        {match.conversation_id !== null && (
          <Link
            href={`/messages?chat=${match.conversation_id}`}
            className={`${cfButtonPrimary} flex-1`}
          >
            Say hello
          </Link>
        )}
        <button type="button" onClick={onSeeMatches} className={`${cfButton} flex-1`}>
          See your matches
        </button>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-3 w-full text-xs font-bold text-slate-300 transition hover:text-white"
      >
        Keep going through today&apos;s builders
      </button>
    </Modal>
  );
}
