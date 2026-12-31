import { FeedHome } from "./FeedHome";
import { FeedRightColumn } from "./FeedRightColumn";
import { ProfileUpdateNotice } from "./ProfileUpdateNotice";
import type { FeedItem } from "./types";
import { ApiError, apiFetch, safeFetch } from "@/lib/api";
import { redirect } from "next/navigation";

type InvestorPost = {
  id: number;
  kind: string;
  title: string;
  created_at: string;
  occurred_at: string;
  ends_at?: string | null;
};

type ChecklistItem = { key: string; done: boolean; hint: string; weight: number };
type Vitality = {
  completeness: number;
  checklist: ChecklistItem[];
  ladder?: { percent: number };
};
type InvestorProfile = {
  full_name?: string;
  headline?: string;
  bio?: string;
  country?: string;
  profile_picture?: string | null;
  is_complete?: boolean;
};
type Me = {
  email: string;
  investor_profile: InvestorProfile | null;
  /** Has been through §6.3's three steps — not the same as a finished profile. */
  onboarding_completed?: boolean;
};

function greetingFor(name: string): string {
  const first = name.trim().split(/\s+/)[0] || "there";
  const hour = new Date().getHours();
  if (hour < 12) return `Good morning, ${first}.`;
  if (hour < 18) return `Good afternoon, ${first}.`;
  return `Good evening, ${first}.`;
}

export default async function FeedPage() {
  let items: FeedItem[];
  let next_cursor: string | null;
  let me: Me;
  let hasPostedToday = false;
  let myPosts: InvestorPost[] = [];
  let vitality: Vitality | null = null;
  let recommendations: {
    organizations: { slug: string; name: string; one_liner?: string; logo?: string | null }[];
    people: { id: number; name: string; headline?: string; profile_picture?: string | null }[];
  } = { organizations: [], people: [] };

  try {
    // Vitality is always loaded: the ladder percent decides the profile
    // warning, and a profile can be "complete" (name, headline, country)
    // and still be at or under 50%.
    const mePromise = apiFetch<Me>("/auth/me/");
    const feedPromise = apiFetch<{ items: FeedItem[]; next_cursor: string | null }>("/feed/");
    const postsPromise = safeFetch(apiFetch<InvestorPost[]>("/investors/me/posts/"), []);
    const recPromise = safeFetch(
      apiFetch<{
        organizations: { slug: string; name: string; one_liner?: string; logo?: string | null }[];
        people: { id: number; name: string; headline?: string; profile_picture?: string | null }[];
      }>("/recommendations/"),
      { organizations: [], people: [] }
    );
    const vitalityPromise = safeFetch(apiFetch<Vitality>("/investors/me/vitality/"), null);

    const [meRes, feed, posts, recRes, vitalityRes] = await Promise.all([
      mePromise,
      feedPromise,
      postsPromise,
      recPromise,
      vitalityPromise,
    ]);
    me = meRes;
    ({ items, next_cursor } = feed);
    myPosts = posts;
    recommendations = recRes;
    vitality = vitalityRes;
    const today = new Date().toISOString().slice(0, 10);
    hasPostedToday = myPosts.some((post) => post.created_at.slice(0, 10) === today);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect("/login");
    throw err;
  }

  // The entry point into §6.3's flow. Here rather than in the sign-in plumbing
  // so an explicit `next` always wins — somebody who clicked "apply" on a job
  // lands on that job, not on onboarding. The flag means "has been through the
  // steps", so skipping steps 2 and 3 still counts and nobody is sent back.
  if (!me.onboarding_completed) redirect("/onboarding");

  const profile = me.investor_profile;
  const profileComplete = Boolean(profile?.is_complete);
  const displayName = profile?.full_name || me.email;
  const events = myPosts
    .filter((post) => post.kind === "events")
    .map((post) => ({
      id: post.id,
      title: post.title,
      occurred_at: post.occurred_at,
      ends_at: post.ends_at,
    }));

  const profilePercent = vitality?.ladder?.percent ?? null;

  return (
    <>
      <ProfileUpdateNotice percent={profilePercent} />
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-beedero-yellow">Feed</p>
          <h1 className="mt-2 text-[2.5rem] font-black leading-none tracking-[-0.02em] sm:text-5xl">
            {greetingFor(displayName)}
          </h1>
        </div>
      </div>

      <FeedHome
        initialItems={items}
        initialCursor={next_cursor}
        composer={{
          name: displayName,
          profilePicture: profile?.profile_picture,
          profileComplete,
          hasPostedToday,
          completeness: vitality?.completeness ?? 0,
          checklist: vitality?.checklist ?? [],
        }}
      />

      <FeedRightColumn
        organizations={recommendations.organizations}
        people={recommendations.people}
        events={events}
      />
    </>
  );
}
