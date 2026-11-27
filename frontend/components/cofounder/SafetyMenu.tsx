"use client";

import { useCallback, useState, useTransition } from "react";

import { blockBuilderAction, reportBuilderAction } from "@/app/(app)/cofounder/actions";
import { Modal } from "@/components/cofounder/Modal";
import { cfButtonPrimary, cfControl } from "@/components/cofounder/styles";

/** Doc §7: block & report, reusing the platform's existing ones — "sem isto
 * não se lança". Deliberately quiet: a small text link under the card rather
 * than a button competing with Interested/Pass, because most people will
 * never need it and the ones who do will look for it. */

const REASONS = [
  { value: "harassment", label: "Harassment or abuse" },
  { value: "scam", label: "Scam or fraud" },
  { value: "unsolicited", label: "Unwanted contact" },
  { value: "other", label: "Something else" },
] as const;

const legendClass = "text-xs font-bold uppercase tracking-wide text-slate-300";

export function SafetyMenu({
  userId,
  name,
  onBlocked,
}: {
  userId: number;
  name: string;
  /** Called once the person has read the confirmation and closed the dialog,
   * not the instant the block lands — so the deck advances past a blocked
   * card only after they've seen that it worked. */
  onBlocked?: () => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start text-xs font-bold text-slate-300 underline underline-offset-2 transition hover:text-white"
      >
        Report or block {name}
      </button>
    );
  }

  return (
    <SafetyDialog
      userId={userId}
      name={name}
      onClose={() => setOpen(false)}
      onBlocked={onBlocked}
    />
  );
}

function SafetyDialog({
  userId,
  name,
  onClose,
  onBlocked,
}: {
  userId: number;
  name: string;
  onClose: () => void;
  onBlocked?: () => void;
}) {
  const [reason, setReason] = useState<string>(REASONS[0].value);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [pending, startTransition] = useTransition();

  const dismiss = useCallback(() => {
    onClose();
    if (blocked) onBlocked?.();
  }, [blocked, onBlocked, onClose]);

  function submitReport() {
    startTransition(async () => {
      setError(null);
      const result = await reportBuilderAction(userId, reason, details.trim());
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setDone("Report sent. Our team reviews every one — you won't hear back unless we need more.");
    });
  }

  function submitBlock() {
    startTransition(async () => {
      setError(null);
      const result = await blockBuilderAction(userId);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setBlocked(true);
      setDone(`${name} is blocked. Neither of you will see the other here or be able to message.`);
    });
  }

  return (
    <Modal size="md" title={`Report or block ${name}`} close={dismiss}>
      {done ? (
        <>
          <p className="text-sm leading-6 text-slate-300">{done}</p>
          <button
            type="button"
            onClick={dismiss}
            className={`${cfButtonPrimary} mt-5 w-full`}
          >
            Done
          </button>
        </>
      ) : (
        <>
          <p className="text-sm leading-6 text-slate-300">
            Reporting sends this to our team. Blocking is immediate and private — {name} is never
            told.
          </p>

          <fieldset className="mt-4">
            <legend className={legendClass}>What&apos;s wrong?</legend>
            <div className="mt-2 flex flex-col gap-1.5">
              {REASONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2 text-sm text-slate-200"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={option.value}
                    checked={reason === option.value}
                    onChange={() => setReason(option.value)}
                    className="size-4 accent-beedero-yellow"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="mt-4 block">
            <span className={legendClass}>Anything else? (optional)</span>
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={1000}
              rows={3}
              className={`${cfControl} mt-2`}
            />
          </label>

          {error && <p className="mt-3 text-sm text-danger-bright">{error}</p>}

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={submitReport}
              className={cfButtonPrimary}
            >
              {pending ? "Sending…" : "Send report"}
            </button>
            {/* Outlined and red rather than filled: blocking is the heavier of
                the two and shouldn't be the easiest thing to hit. */}
            <button
              type="button"
              disabled={pending}
              onClick={submitBlock}
              className="min-h-11 rounded-lg border border-danger-bright/60 px-4 text-sm font-bold text-danger-bright transition hover:bg-danger-bright/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-beedero-yellow disabled:cursor-not-allowed disabled:opacity-50"
            >
              Block {name}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="text-xs font-bold text-slate-300 transition hover:text-white"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
