"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { cfButton } from "@/components/cofounder/styles";

const FOCUSABLE =
  'button:not(:disabled),input,select,textarea,a[href],[tabindex="0"]';

/**
 * The Figma's dialog, used by every modal in this module: dim the page, trap
 * the tab ring inside the panel, close on Escape or a click on the backdrop,
 * and hand focus back to whatever opened it.
 */
/** Two widths, as separate strings rather than a class the caller overrides:
 *  nothing here merges Tailwind classes, so two `max-w-*` on one element would
 *  be decided by the generated CSS order. */
const WIDTHS = { md: "max-w-md", lg: "max-w-2xl" } as const;

export function Modal({
  title,
  eyebrow,
  size = "lg",
  close,
  children,
}: {
  title: string;
  eyebrow?: string;
  size?: keyof typeof WIDTHS;
  close: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Held in a ref so the effect below runs once, on open. A caller whose
  // `close` is rebuilt on a state change (SafetyMenu's is) would otherwise
  // tear the dialog down and re-focus the panel mid-use.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === panelRef.current)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[90dvh] w-full ${WIDTHS[size]} overflow-y-auto rounded-2xl border border-white/20 bg-[#191c23] p-5 text-white shadow-2xl outline-none sm:p-8`}
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-beedero-yellow">
                {eyebrow}
              </p>
            )}
            <h2 className={`text-2xl font-black tracking-[-0.02em] ${eyebrow ? "mt-2" : ""}`}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className={`${cfButton} shrink-0`}
          >
            <X className="size-5 shrink-0" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
