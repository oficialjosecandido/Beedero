"use client";

import { useRouter } from "next/navigation";

/**
 * Same pattern as OrgProfileActions: history back when we came from Beedero,
 * otherwise Discover — so a cold open / new tab still has somewhere to go.
 */
export function ProfileBackButton({ fallbackHref = "/discovery" }: { fallbackHref?: string }) {
  const router = useRouter();

  function goBack() {
    if (typeof window !== "undefined" && document.referrer.startsWith(window.location.origin)) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-white/45 transition hover:text-beedero-yellow"
    >
      <span aria-hidden="true">←</span>
      Back
    </button>
  );
}
