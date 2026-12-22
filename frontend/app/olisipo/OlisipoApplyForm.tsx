"use client";

import { useActionState } from "react";

import { verifySignInCodeAction, type SignInState } from "@/lib/auth-actions";

import { applyToOlisipoAction, type OlisipoApplyState } from "./actions";

const fieldClass =
  "h-12 rounded-[10px] border border-[#4A4843] bg-[#1E1E1C] px-3.5 text-base text-[#F5F3EE] outline-none focus:border-[#FFD43B]";

export function OlisipoApplyForm({ applied }: { applied: boolean }) {
  const [applyState, applyAction, applyPending] = useActionState<OlisipoApplyState, FormData>(
    applyToOlisipoAction,
    null
  );
  const [codeState, codeAction, codePending] = useActionState<SignInState, FormData>(
    verifySignInCodeAction,
    null
  );

  if (applied || (applyState && "applied" in applyState && applyState.applied)) {
    return (
      <div className="rounded-2xl border border-[#FFD43B]/40 bg-[#1E1E1C] px-5 py-6">
        <p className="text-lg font-semibold text-[#FFD43B]">Application received</p>
        <p className="mt-2 text-[15px] leading-6 text-[#C9C6BE]">
          The club host reads every application and will reply by email. Your Beedero profile stays
          yours either way.
        </p>
      </div>
    );
  }

  const sentEmail = applyState && "sent" in applyState ? applyState.sent : null;

  if (sentEmail) {
    return (
      <form action={codeAction} className="flex flex-col gap-4">
        <input type="hidden" name="next" value="/olisipo?applied=1" />
        <p className="text-[15px] leading-6 text-[#C9C6BE]">
          Application saved. We sent a 6-digit code to <span className="font-semibold text-[#F5F3EE]">{sentEmail}</span>{" "}
          to confirm your address and create your Beedero profile.
        </p>
        {codeState?.error && <p className="text-sm text-[#FFD43B]">{codeState.error}</p>}
        <label className="flex flex-col gap-2 text-[15px] font-medium">
          Sign-in code
          <input
            name="code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={7}
            required
            autoFocus
            placeholder="123456"
            className={`${fieldClass} text-center font-mono text-2xl tracking-[0.4em]`}
          />
        </label>
        <button
          type="submit"
          disabled={codePending}
          className="min-h-[52px] self-start rounded-full bg-[#FFD43B] px-7 text-[17px] font-semibold text-[#111110] disabled:opacity-50"
        >
          {codePending ? "Confirming…" : "Confirm and finish"}
        </button>
      </form>
    );
  }

  return (
    <form action={applyAction} className="flex flex-col gap-[18px]">
      {applyState && "error" in applyState && (
        <p className="text-sm text-[#FFD43B]">{applyState.error}</p>
      )}
      <div className="flex flex-wrap gap-4">
        <label className="flex min-w-[200px] flex-1 flex-col gap-2 text-[15px] font-medium">
          Full name
          <input name="full_name" type="text" required autoComplete="name" className={fieldClass} />
        </label>
        <label className="flex min-w-[200px] flex-1 flex-col gap-2 text-[15px] font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className={fieldClass} />
        </label>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex min-w-[200px] flex-1 flex-col gap-2 text-[15px] font-medium">
          Your company or startup
          <input name="company" type="text" required className={fieldClass} />
        </label>
        <label className="flex min-w-[200px] flex-1 flex-col gap-2 text-[15px] font-medium">
          LinkedIn profile
          <input name="linkedin_url" type="url" placeholder="https://" className={fieldClass} />
        </label>
      </div>
      <label className="flex flex-col gap-2 text-[15px] font-medium">
        What would you bring to the table, and what do you hope to get?
        <textarea
          name="note"
          rows={4}
          required
          minLength={20}
          className="rounded-[10px] border border-[#4A4843] bg-[#1E1E1C] px-3.5 py-3 text-base text-[#F5F3EE] outline-none focus:border-[#FFD43B]"
        />
      </label>
      <button
        type="submit"
        disabled={applyPending}
        className="min-h-[52px] self-start rounded-full bg-[#FFD43B] px-7 text-[17px] font-semibold text-[#111110] disabled:opacity-50"
      >
        {applyPending ? "Sending…" : "Send my application"}
      </button>
      <p className="text-sm text-[#C9C6BE]">
        We’ll email you a code to confirm your address. No password needed.
      </p>
    </form>
  );
}
