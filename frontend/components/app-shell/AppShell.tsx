"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  BellDot,
  BriefcaseBusiness,
  Building2,
  CircleUserRound,
  Handshake,
  Menu,
  MessageCircle,
  Newspaper,
  Search,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { ProfileSwitcher } from "@/components/ProfileSwitcher";
import { CreateOrgButton } from "@/components/CreateOrgButton";
import { useMessaging } from "@/lib/messaging-context";
import { useNotifications } from "@/lib/notifications-context";
import { fetchProfileSwitcher } from "@/lib/profile-switcher-client";

import { RightSidebarProvider } from "./RightSidebar";

export type ShellOrg = { slug: string; name: string; logo?: string | null };

type Props = {
  children: ReactNode;
  orgs?: ShellOrg[];
};

type NavItem = {
  label: string;
  shortLabel: string;
  href: string;
  match: (path: string) => boolean;
  Icon: LucideIcon;
  mobile?: boolean;
  badgeKey?: "notifications" | "messages";
};

const DESKTOP_NAV: NavItem[] = [
  { label: "Feed", shortLabel: "Feed", href: "/feed", match: (p) => p.startsWith("/feed"), Icon: Newspaper, mobile: true },
  { label: "Discover", shortLabel: "Discover", href: "/discovery", match: (p) => p.startsWith("/discovery"), Icon: Search, mobile: true },
  {
    label: "My network",
    shortLabel: "Network",
    href: "/network",
    match: (p) => p.startsWith("/network") || p.startsWith("/connections"),
    Icon: UsersRound,
  },
  {
    label: "Notifications",
    shortLabel: "Alerts",
    href: "/notifications",
    match: (p) => p.startsWith("/notifications"),
    Icon: BellDot,
    mobile: true,
    badgeKey: "notifications",
  },
  {
    label: "Messages",
    shortLabel: "Messages",
    href: "/messages",
    match: (p) => p.startsWith("/messages"),
    Icon: MessageCircle,
    mobile: true,
    badgeKey: "messages",
  },
  // /opportunities, not /jobs: /jobs is the public, index-able board a stranger
  // lands on from Google (doc §3.2), and two pages can't own one path.
  {
    label: "Opportunities",
    shortLabel: "Jobs",
    href: "/opportunities",
    match: (p) => p.startsWith("/opportunities"),
    Icon: BriefcaseBusiness,
  },
  // Investor pipeline — hidden until the feature is ready to ship.
  {
    label: "My profile",
    shortLabel: "Profile",
    href: "/profile",
    match: (p) => p.startsWith("/profile"),
    Icon: CircleUserRound,
    mobile: true,
  },
  // Last in the list, as in the design. `Handshake` rather than the design's
  // second `UsersRound`: two identical icons in one sidebar read as the same
  // destination.
  {
    label: "Find a Co-Founder",
    shortLabel: "Co-founder",
    href: "/cofounder",
    match: (p) => p.startsWith("/cofounder"),
    Icon: Handshake,
  },
];

/**
 * The bottom bar fits five destinations on a phone; the sidebar holds eight.
 * So `mobile: true` marks what gets a slot of its own, and everything else is
 * reached through "More" — nothing in the sidebar is unreachable on a phone.
 */
const MOBILE_NAV = DESKTOP_NAV.filter((item) => item.mobile);
const MOBILE_MORE = DESKTOP_NAV.filter((item) => !item.mobile);

/**
 * The sidebar's org list has two sources and neither is reliable alone:
 *
 *   - the `(app)` layout's server fetch, passed in as `orgs`. Fresh on a full
 *     page load, but Next's partial rendering means "shared layouts won't
 *     automatically be refetched on every navigation, only the page segment
 *     that changes" — so it goes stale the moment you join an org and click
 *     your way back here. It is also `[]` whenever that fetch fails, because
 *     the layout wraps it in `safeFetch(..., [])`, which makes a hiccup
 *     indistinguishable from "you belong to nothing".
 *   - `/api/profile-switcher`, read on mount. Fresh after a mutation that
 *     clears its cache, stale after one that doesn't.
 *
 * Both read the same authenticated `GET /orgs/`, so neither can invent a
 * membership: anything in either list is one the viewer really has. Merging
 * them is therefore safe and removes both stale-empty failure modes. The
 * residue is an org you *left* lingering until a reload — a far smaller lie
 * than hiding one you are in.
 */
function mergeOrgs(fromServer: ShellOrg[], fromClient: ShellOrg[] | null): ShellOrg[] {
  if (fromClient === null) return fromServer;
  const merged = [...fromServer];
  const known = new Set(merged.map((org) => org.slug));
  for (const org of fromClient) {
    if (!known.has(org.slug)) merged.push(org);
  }
  return merged;
}

function navClass(active: boolean) {
  return active
    ? "flex min-h-[46px] items-center gap-3 bg-beedero-yellow px-3 py-3 text-sm font-extrabold text-beedero-black"
    : "flex min-h-[46px] items-center gap-3 px-3 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white";
}

/** The design's header count pill — sits on the icon's top-right corner. */
function CountPill({ count }: { count: number }) {
  return (
    <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-beedero-yellow px-1 text-[9px] font-black text-beedero-black">
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Messages get a header shortcut of their own, next to the bell. */
function HeaderMessagesLink() {
  const { unreadTotal } = useMessaging();

  return (
    <Link
      href="/messages"
      className="relative grid size-10 place-items-center border border-white/10 text-white/75 transition hover:border-beedero-yellow"
      aria-label={
        unreadTotal > 0 ? `Open messages, ${unreadTotal} unread` : "Open messages"
      }
    >
      <MessageCircle size={18} strokeWidth={1.8} aria-hidden />
      {unreadTotal > 0 && <CountPill count={unreadTotal} />}
    </Link>
  );
}

function HeaderNotificationButton() {
  const [open, setOpen] = useState(false);
  const { unread, items, loading, refresh } = useNotifications();

  // The shell only polls unread_count; items stay empty until refresh runs
  // (normally on /notifications). Load the list when the dropdown opens so
  // the badge and the preview stay in sync.
  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  const preview = items.slice(0, 3);
  const awaitingList = loading && preview.length === 0;
  const showEmpty = !loading && preview.length === 0;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-10 place-items-center border border-white/10 text-white/75 transition hover:border-beedero-yellow"
        aria-label={unread > 0 ? `Open notifications, ${unread} unread` : "Open notifications"}
        aria-expanded={open}
      >
        <Bell size={18} strokeWidth={1.8} aria-hidden />
        {unread > 0 && <CountPill count={unread} />}
      </button>
      {open && (
        <section className="fixed right-4 top-[78px] z-40 w-[330px] border border-white/15 bg-[#171a20] p-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black">Notifications</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-white/50 hover:text-white"
              aria-label="Close notifications"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          {preview.map((note) => (
            <div key={note.id} className="flex gap-3 border-t border-white/10 py-4 text-sm text-white/80">
              <BellDot size={16} className="mt-0.5 shrink-0 text-white/50" aria-hidden />
              <span>{note.title || note.body}</span>
            </div>
          ))}
          {awaitingList && preview.length === 0 && (
            <p className="border-t border-white/10 py-4 text-sm text-white/45">Loading…</p>
          )}
          {showEmpty && (
            <p className="border-t border-white/10 py-4 text-sm text-white/45">No notifications yet.</p>
          )}
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block pt-2 text-xs font-bold text-beedero-yellow"
          >
            View all notifications →
          </Link>
        </section>
      )}
    </div>
  );
}

export function AppShell({ children, orgs = [] }: Props) {
  const pathname = usePathname();
  const { unread: notifUnread } = useNotifications();
  const { unreadTotal: messagesUnread } = useMessaging();
  const [rightSidebar, setRightSidebar] = useState<ReactNode | null>(null);
  const onRightSidebarChange = useCallback((node: ReactNode | null) => {
    setRightSidebar(node);
  }, []);

  // Shares the module-level cache and in-flight promise with the header's
  // ProfileSwitcher, so this costs no extra request — and it guarantees the
  // sidebar and the avatar menu can never disagree about your organisations.
  const [clientOrgs, setClientOrgs] = useState<ShellOrg[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchProfileSwitcher().then((data) => {
      if (data && !cancelled) setClientOrgs(data.orgs);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const sidebarOrgs = mergeOrgs(orgs, clientOrgs);

  const badges: Record<"notifications" | "messages", number> = {
    notifications: notifUnread,
    messages: messagesUnread,
  };

  // The phone-only "More" sheet. Links inside it close it on click rather than
  // on a pathname effect: tapping the link you are already on wouldn't change
  // the pathname, and the sheet would stay open over the page.
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MOBILE_MORE.some((item) => item.match(pathname));
  useEffect(() => {
    if (!moreOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  return (
    <div className="min-h-screen bg-app-bg text-[#f4f4f1]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-app-bg/95 px-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex h-[70px] w-full max-w-[1440px] items-center gap-5">
          <Link href="/feed" className="text-xl font-black uppercase tracking-[-0.02em]">
            beedero<span className="text-beedero-yellow">.</span>
          </Link>

          <label className="hidden max-w-[520px] flex-1 items-center gap-3 border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white/40 md:flex">
            <Search size={15} strokeWidth={1.8} aria-hidden />
            <input
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-white/40"
              placeholder="Search people, organisations, skills…"
              disabled
              aria-label="Search (coming soon)"
            />
          </label>

          <div className="ml-auto flex items-center gap-3">
            <HeaderMessagesLink />
            <HeaderNotificationButton />
            <div className="[&_button]:size-10 [&_button]:rounded-full [&_button]:bg-transparent [&_button]:p-0 [&_button]:pr-0 [&_button]:text-white [&_button]:hover:bg-transparent [&_button>svg]:hidden [&_img]:size-10 [&_button>span]:size-10 [&_button>span]:bg-[#68738a] [&_button>span]:text-xs [&_button>span]:font-black [&_button>span]:text-white">
              <ProfileSwitcher />
            </div>
          </div>
        </div>
      </header>

      <div
        className={`mx-auto grid w-full max-w-[1440px] gap-6 px-4 py-6 pb-24 sm:px-6 lg:pb-8 ${
          rightSidebar
            ? "lg:grid-cols-[222px_minmax(0,1fr)_minmax(280px,340px)]"
            : "lg:grid-cols-[222px_1fr]"
        }`}
      >
        <aside className="hidden lg:block">
          <div className="sticky top-[94px]">
            <nav className="grid gap-1" aria-label="Primary">
              {DESKTOP_NAV.map(({ label, href, match, Icon, badgeKey }) => {
                const active = match(pathname);
                const badge = badgeKey ? badges[badgeKey] : 0;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={navClass(active)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={17} strokeWidth={1.8} aria-hidden />
                    {label}
                    {badge > 0 && (
                      <span
                        className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          active
                            ? "bg-beedero-black text-beedero-yellow"
                            : "bg-beedero-yellow text-beedero-black"
                        }`}
                      >
                        {badge > 9 ? "9+" : badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-7 border-t border-white/10 pt-5">
              {sidebarOrgs.length === 0 ? (
                <CreateOrgButton
                  variant="sidebar"
                  label="Join or create organisation"
                  href="/orgs/new"
                  className="mt-0"
                />
              ) : (
                <>
                  <p className="px-3 text-[10px] font-black uppercase tracking-[0.18em] text-white/35">
                    Your organisations
                  </p>
                  <ul className="mt-3">
                    {sidebarOrgs.slice(0, 4).map((org, index) => (
                      <li key={org.slug}>
                        <Link
                          href={`/dashboard/${org.slug}`}
                          className="flex items-center gap-3 px-3 py-2 hover:bg-white/5"
                        >
                          {org.logo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={org.logo}
                              alt=""
                              className="size-4 shrink-0 rounded-sm object-cover"
                            />
                          ) : (
                            <Building2
                              size={16}
                              className={
                                index === 0
                                  ? "shrink-0 text-beedero-yellow"
                                  : "shrink-0 text-white/40"
                              }
                              aria-hidden
                            />
                          )}
                          <span
                            className={`flex-1 truncate text-sm ${index === 0 ? "font-bold" : ""}`}
                          >
                            {org.name}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <CreateOrgButton
                    variant="sidebar"
                    label="Manage organisations"
                    href="/organisations"
                    className="mt-2"
                  />
                </>
              )}
            </div>
          </div>
        </aside>

        <RightSidebarProvider onChange={onRightSidebarChange}>
          <section className="min-w-0">{children}</section>
        </RightSidebarProvider>

        {rightSidebar && (
          <aside className="hidden lg:block">
            <div className="sticky top-[94px] space-y-4">{rightSidebar}</div>
          </aside>
        )}
      </div>

      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          {/* Pointer affordance only — Escape and the close button cover the
              keyboard, so this doesn't need to be reachable by tab. */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setMoreOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <div
            id="mobile-more"
            className="absolute inset-x-0 bottom-0 max-h-[70dvh] overflow-y-auto border-t border-white/15 bg-[#171a20] pb-3 shadow-2xl"
          >
            <div className="flex items-center justify-between px-3 py-2">
              <h2 className="px-1 text-[10px] font-black uppercase tracking-[0.18em] text-white/35">
                More
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="grid size-10 place-items-center text-white/60 hover:text-white"
              >
                <X size={18} strokeWidth={1.8} aria-hidden />
              </button>
            </div>
            <nav className="grid gap-1" aria-label="More">
              {MOBILE_MORE.map(({ label, href, match, Icon }) => {
                const active = match(pathname);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMoreOpen(false)}
                    className={navClass(active)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={17} strokeWidth={1.8} aria-hidden />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-white/10 bg-app-bg/95 px-1 py-2 backdrop-blur lg:hidden"
        // Even columns rather than `justify-around`, so adding to `MOBILE_NAV`
        // can't push the last tab off a 320px screen. Inline because Tailwind
        // only emits the `grid-cols-*` classes it can see in the source.
        style={{ gridTemplateColumns: `repeat(${MOBILE_NAV.length + 1}, minmax(0, 1fr))` }}
        aria-label="Mobile"
      >
        {MOBILE_NAV.map(({ shortLabel, href, match, Icon, badgeKey }) => {
          const active = match(pathname);
          const badge = badgeKey ? badges[badgeKey] : 0;
          return (
            <Link
              key={href}
              href={href}
              className={`relative grid min-h-12 place-items-center gap-1 px-1 text-[10px] ${
                active ? "text-beedero-yellow" : "text-white/55"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden />
              {badge > 0 && (
                <span className="absolute right-1 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-beedero-yellow px-0.5 text-[9px] font-black text-beedero-black">
                  {badge > 9 ? "9+" : badge}
                </span>
              )}
              <span className="max-w-full truncate">{shortLabel}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-controls="mobile-more"
          className={`grid min-h-12 place-items-center gap-1 px-1 text-[10px] ${
            moreActive ? "text-beedero-yellow" : "text-white/55"
          }`}
        >
          <Menu size={18} strokeWidth={1.8} aria-hidden />
          <span className="max-w-full truncate">More</span>
        </button>
      </nav>
    </div>
  );
}
