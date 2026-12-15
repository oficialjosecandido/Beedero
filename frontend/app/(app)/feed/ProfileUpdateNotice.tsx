import Link from "next/link";

/**
 * Shown on the feed until the verification ladder is above 50%
 * (accounts/ladder.py). Exactly 50% is the halfway gate, not past it.
 */
export function ProfileUpdateNotice({ percent }: { percent: number | null }) {
  if (percent == null || percent > 50) return null;

  return (
    <div className="mb-5 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-white/80">
      <p className="min-w-0 flex-1 text-sm">
        Your profile is at {percent}%. Finish it so people can find you.{" "}
        <Link
          href="/profile"
          className="font-bold text-beedero-yellow underline underline-offset-2"
        >
          Update your profile
        </Link>
      </p>
    </div>
  );
}
