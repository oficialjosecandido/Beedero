"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { sendConnectionRequestAction } from "@/app/(app)/connections/actions";
import { Initials, Seal } from "@/components/app-shell/ui";
import { LOCKED_BODY, LOCKED_TITLE } from "@/lib/connection-gate";

type ConnectionStatus = "none" | "pending_sent" | "pending_received" | "connected";

export type SuggestedPerson = {
  id: number;
  name: string;
  headline?: string;
  handle?: string | null;
  is_verified?: boolean;
  city?: string;
  profile_picture?: string | null;
  connection_status?: ConnectionStatus;
};

/**
 * Always-on strip on Discover: three or four people to connect with, even
 * when the search above returns nothing. Independent of filters on purpose.
 */
export function SuggestedConnections({
  people,
  canRequest,
}: {
  people: SuggestedPerson[];
  canRequest: boolean;
}) {
  if (people.length === 0) return null;

  return (
    <section aria-labelledby="suggested-connections-heading" className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-beedero-yellow">
            Suggested for you
          </p>
          <h2 id="suggested-connections-heading" className="mt-1 text-lg font-black tracking-[-0.02em]">
            People to connect with
          </h2>
        </div>
        {!canRequest && (
          <Link href="/profile" className="text-xs font-bold text-beedero-yellow hover:underline">
            Finish profile to connect
          </Link>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {people.map((person) => (
          <li key={person.id}>
            <SuggestionCard person={person} canRequest={canRequest} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SuggestionCard({
  person,
  canRequest,
}: {
  person: SuggestedPerson;
  canRequest: boolean;
}) {
  const [status, setStatus] = useState<ConnectionStatus>(person.connection_status ?? "none");
  const [locked, setLocked] = useState(false);
  const [pending, startTransition] = useTransition();
  const href = person.handle ? `/p/${person.handle}` : null;
  const firstName = person.name.trim().split(/\s+/)[0] || person.name;

  function connect() {
    if (!canRequest) {
      setLocked(true);
      return;
    }
    startTransition(async () => {
      const result = await sendConnectionRequestAction(person.id, "");
      if ("error" in result) {
        if (result.locked) {
          setLocked(true);
          return;
        }
        toast.error(result.error);
        return;
      }
      setStatus("pending_sent");
      toast.success(`Request sent to ${firstName}`);
    });
  }

  return (
    <article className="flex h-full flex-col border border-white/10 bg-white/[0.025] p-4">
      <div className="flex items-start gap-3">
        {href ? (
          <Link href={href} className="shrink-0">
            <Avatar person={person} />
          </Link>
        ) : (
          <Avatar person={person} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {href ? (
              <Link href={href} className="truncate text-sm font-bold hover:underline">
                {person.name}
              </Link>
            ) : (
              <p className="truncate text-sm font-bold">{person.name}</p>
            )}
            {person.is_verified && <Seal />}
          </div>
          {person.headline && (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/55">{person.headline}</p>
          )}
          {person.city && <p className="mt-2 text-[11px] text-white/35">{person.city}</p>}
        </div>
      </div>

      {locked ? (
        <div className="mt-4 border border-beedero-yellow/35 bg-beedero-yellow/[0.06] p-3" role="status">
          <p className="text-xs font-black text-beedero-yellow">{LOCKED_TITLE}</p>
          <p className="mt-1 text-[11px] leading-4 text-white/60">{LOCKED_BODY}</p>
          <Link href="/profile" className="mt-2 inline-block text-[11px] font-bold text-beedero-yellow hover:underline">
            Finish my profile
          </Link>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {status === "pending_sent" ? (
            <span className="border border-white/15 px-3 py-2 text-[11px] font-bold text-white/45">
              Request sent
            </span>
          ) : status === "pending_received" ? (
            <Link
              href="/network"
              className="bg-beedero-yellow px-3 py-2 text-[11px] font-black text-beedero-black"
            >
              Respond
            </Link>
          ) : status === "connected" ? (
            <span className="border border-white/15 px-3 py-2 text-[11px] font-bold text-white/45">
              Connected
            </span>
          ) : (
            <button
              type="button"
              onClick={connect}
              disabled={pending}
              className="bg-beedero-yellow px-3 py-2 text-[11px] font-black text-beedero-black disabled:opacity-50"
            >
              {pending ? "Sending…" : "Connect"}
            </button>
          )}
          {href && (
            <Link
              href={href}
              className="border border-white/15 px-3 py-2 text-[11px] font-bold text-white/60 transition hover:border-beedero-yellow/40 hover:text-beedero-yellow"
            >
              View
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

function Avatar({ person }: { person: SuggestedPerson }) {
  if (person.profile_picture) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        loading="lazy"
        src={person.profile_picture}
        alt=""
        className="size-11 rounded-full object-cover"
      />
    );
  }
  return <Initials name={person.name} className="size-11 text-xs" />;
}
