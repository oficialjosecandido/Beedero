"use client";

import { MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Seal } from "@/components/app-shell/ui";
import {
  commitmentLabel,
  cardTint,
  sectorLabel,
  strengthLabel,
  type BuilderCard,
} from "@/lib/cofounder-options";
import { formatAtHandle } from "@/lib/handles";

/** Two letters for the washed circle on the header, the way the Figma draws
 *  someone who has no picture. */
function initialsFor(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

/** The tags across the top of the details: the five things the Figma puts
 *  there, in its order, skipping whatever this person left blank. */
function tagsFor(card: BuilderCard): string[] {
  return [
    card.primary_strength_label || strengthLabel(card.primary_strength),
    card.country,
    ...(card.sectors ?? []).map(sectorLabel),
    card.has_idea ? "Working on an idea" : "Open to an idea",
    card.commitment_label || commitmentLabel(card.commitment),
  ].filter(Boolean);
}

/**
 * Everything below the card's header, also used on its own inside the profile
 * dialog. The three prompts land in the Figma's three slots: why they're
 * building reads as the opening paragraph, who they're looking for fills the
 * highlighted block, and their superpower sits beside the idea.
 */
export function ProfileDetails({ card }: { card: BuilderCard }) {
  const lookingFor = (card.looking_for ?? []).map(strengthLabel).join(", ");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tagsFor(card).map((tag) => (
          <span
            key={tag}
            className="rounded-md border border-white/20 px-3 py-1.5 text-xs text-slate-200"
          >
            {tag}
          </span>
        ))}
      </div>

      {/* Credibility first (doc §9): what an organisation or the registry has
          confirmed about this person, before anything they wrote themselves. */}
      {card.attestations?.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-white/15 bg-white/[0.03] p-4">
          {card.attestations.slice(0, 3).map((attestation) => (
            <li key={`${attestation.kind}-${attestation.label}`} className="text-xs text-slate-300">
              <span className="font-bold text-white">{attestation.label}</span>
              {attestation.detail ? ` — ${attestation.detail}` : ""}
            </li>
          ))}
        </ul>
      )}

      {(card.headline || card.prompts?.why_building) && (
        <p className="text-sm leading-7 text-slate-300">
          {card.prompts?.why_building || card.headline}
        </p>
      )}

      {(lookingFor || card.prompts?.ideal_cofounder) && (
        <section className="border-l-2 border-beedero-yellow bg-beedero-yellow/5 p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-beedero-yellow">
            Looking for a co-founder
          </h3>
          {lookingFor && <p className="mt-2 text-sm font-bold">{lookingFor}</p>}
          {card.prompts?.ideal_cofounder && (
            <p className="mt-2 text-sm leading-6 text-slate-300">{card.prompts.ideal_cofounder}</p>
          )}
        </section>
      )}

      {card.has_idea && card.idea_pitch && (
        <section>
          <h3 className="font-bold">The idea</h3>
          <p className="mt-2 text-sm leading-6 text-slate-300">{card.idea_pitch}</p>
        </section>
      )}

      {card.prompts?.superpower && (
        <section>
          <h3 className="font-bold">Their superpower</h3>
          <p className="mt-2 text-sm leading-6 text-slate-300">{card.prompts.superpower}</p>
        </section>
      )}

      {card.skills?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {card.skills.slice(0, 8).map((skill) => (
            <span key={skill} className="rounded-full bg-white/10 px-3 py-1.5 text-xs">
              {skill}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The card as the deck shows it: a washed header carrying the one thing that
 * decides whether to read on — what this person brings, who they are, and
 * whether a seal sits next to the name — over the details.
 */
export function BuilderCardView({
  card,
  footer,
}: {
  card: BuilderCard;
  /** The deck's "View profile" button, which the design puts inside the card
   *  rather than under it. */
  footer?: ReactNode;
}) {
  const strength = card.primary_strength_label || strengthLabel(card.primary_strength);

  return (
    <article className="overflow-hidden rounded-2xl border border-white/15 bg-[#191c23]">
      <div
        className="flex items-center justify-between gap-4 p-6 text-[#171b20] sm:p-8"
        style={{ backgroundColor: cardTint(card.id) }}
      >
        <div className="min-w-0">
          <span className="text-sm font-bold">{strength ? `${strength} co-founder` : "Builder"}</span>
          <h2 className="mt-3 flex flex-wrap items-center gap-2 text-3xl font-black">
            {card.handle ? (
              <Link href={`/p/${card.handle}`} className="hover:underline">
                {card.name}
              </Link>
            ) : (
              card.name
            )}
            {card.is_verified && <Seal />}
          </h2>
          <p className="mt-3 flex items-center gap-2 text-sm">
            {card.country ? (
              <>
                <MapPin className="size-4 shrink-0" aria-hidden />
                {card.country}
              </>
            ) : (
              card.handle && formatAtHandle(card.handle)
            )}
          </p>
        </div>
        {card.profile_picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            loading="lazy"
            src={card.profile_picture}
            alt=""
            className="size-20 shrink-0 rounded-full border border-black/20 object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-20 shrink-0 place-items-center rounded-full border border-black/20 bg-white/30 text-3xl font-black"
          >
            {initialsFor(card.name)}
          </span>
        )}
      </div>

      <div className="space-y-5 p-5 sm:p-7">
        <ProfileDetails card={card} />
        {footer}
      </div>
    </article>
  );
}
