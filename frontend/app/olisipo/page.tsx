import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import Link from "next/link";

import { COMPANY } from "@/lib/legal-content";
import { loadFounder } from "@/lib/founder";
import { pageMetadata } from "@/lib/site-metadata";

import { OlisipoApplyForm } from "./OlisipoApplyForm";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});

export const metadata: Metadata = pageMetadata({
  title: "Olisipo, a Beedero business club",
  description:
    "A dinner a month with Lisbon founders and business owners who are who they say they are. Apply to join Olisipo, by application.",
  path: "/olisipo",
  keywords: [
    "Olisipo",
    "Beedero club",
    "Lisbon founders dinner",
    "business club Lisbon",
    "founder community Lisbon",
  ],
});

const MONTH_ITEMS = [
  {
    title: "A guest at the table",
    body: "Every dinner has an invited guest who talks about one topic they know deeply: fundraising, sales, law, hiring, AI. Short talk, long questions. Everyone leaves knowing more.",
  },
  {
    title: "An ask and an offer",
    body: "Before each dinner, every member posts one thing they need and one thing they can give. You arrive knowing who to talk to.",
  },
  {
    title: "The hot seat",
    body: "One member brings a real problem: hiring, pricing, a round, a partner. The table works on it together.",
  },
  {
    title: "Connections that turn into business",
    body: "Members become partners, clients and suppliers. Intros promised at dinner are made on Beedero, and we check a few days later that they happened.",
  },
  {
    title: "A monthly update",
    body: "A short note to the club on how your company is doing. It keeps everyone honest, and it builds your track record on Beedero.",
  },
] as const;

const FOUNDING = [
  "Membership is free while the club gets going.",
  "When it becomes paid, founding members keep a lower price for as long as they stay.",
  "Your company's page on Beedero is included.",
  "A say in who joins next, which guests we invite and where we meet.",
] as const;

const FAQ = [
  {
    q: "Is it free?",
    a: "Yes, for the 10 founding members while the club gets going. Later it will have an annual fee, and founding members keep a lower one.",
  },
  {
    q: "Who can join?",
    a: "Founders and business owners, of a startup or an established company, who live in or near Lisbon and can come to most dinners.",
  },
  {
    q: "Who are the guests?",
    a: "People with something worth learning: experienced founders, investors, lawyers, operators. Each dinner has one guest and one topic, and members help choose them.",
  },
  {
    q: "Can I do business with other members?",
    a: "That's the idea. Partnerships, contracts and clients come naturally once people trust each other. What we ask is no hard selling at the table.",
  },
  {
    q: "Why do I need a Beedero profile?",
    a: "It's how members know each other is real, and where the club lives between dinners. The profile is free.",
  },
  {
    q: "What if I miss a dinner?",
    a: "It happens. The asks, offers and updates are on Beedero, so you don't lose the thread.",
  },
  {
    q: "Will there be clubs in other cities?",
    a: "That's the plan. Each club takes the Roman name of its city. Olisipo, Lisbon, is the first.",
  },
] as const;

function HexMark({ className }: { className?: string }) {
  return (
    <svg role="img" aria-label="Beedero" viewBox="0 0 104 100" className={className}>
      <polygon points="26,4 48,16 48,40 26,52 4,40 4,16" fill="#FFD43B" />
      <polygon points="78,4 100,16 100,40 78,52 56,40 56,16" fill="#FFD43B" />
      <polygon points="52,48 74,60 74,84 52,96 30,84 30,60" fill="#FFD43B" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#FFD43B"
      strokeWidth="2.5"
      className="mt-0.5 shrink-0"
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

export default async function OlisipoPage({
  searchParams,
}: {
  searchParams: Promise<{ applied?: string }>;
}) {
  const { applied } = await searchParams;
  const founder = await loadFounder();

  return (
    <div className="min-h-screen bg-[#FFD43B] text-[#111110]">
      <header className="bg-[#111110] text-[#F5F3EE]">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link href="/" className="flex items-center gap-3 text-[#F5F3EE] no-underline">
            <HexMark className="size-8" />
            <span className={`${spaceGrotesk.className} text-lg font-bold tracking-[0.06em]`}>
              BEEDERO
            </span>
            <span className="text-lg text-[#8E8B84]">/</span>
            <span className={`${spaceGrotesk.className} text-lg font-medium`}>Olisipo</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-6 text-[15px]">
            <a href="#how" className="text-[#D8D5CD] no-underline hover:text-white">
              How it works
            </a>
            <a href="#month" className="text-[#D8D5CD] no-underline hover:text-white">
              Each month
            </a>
            <a href="#faq" className="text-[#D8D5CD] no-underline hover:text-white">
              FAQ
            </a>
            <a
              href="#apply"
              className="rounded-full bg-[#FFD43B] px-5 py-3 font-semibold text-[#111110] no-underline"
            >
              Apply to join
            </a>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#111110] text-[#F5F3EE]">
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="absolute -right-[120px] top-5 size-[520px] opacity-[0.12]"
        >
          <polygon points="30,8 52,20 52,44 30,56 8,44 8,20" fill="none" stroke="#FFD43B" strokeWidth="1.5" />
          <polygon points="74,8 96,20 96,44 74,56 52,44 52,20" fill="none" stroke="#FFD43B" strokeWidth="1.5" />
          <polygon points="52,44 74,56 74,80 52,92 30,80 30,56" fill="none" stroke="#FFD43B" strokeWidth="1.5" />
        </svg>
        <div className="relative mx-auto flex max-w-[1160px] flex-col gap-7 px-6 pb-20 pt-16 sm:pb-28 sm:pt-24">
          <p className="text-[15px] font-semibold uppercase tracking-[0.12em] text-[#FFD43B]">
            A Beedero business club · Lisbon
          </p>
          <h1
            className={`${spaceGrotesk.className} max-w-[920px] text-[clamp(48px,7vw,96px)] font-bold leading-none tracking-[-0.02em]`}
          >
            Olisipo
          </h1>
          <p
            className={`${spaceGrotesk.className} max-w-[860px] text-[clamp(24px,3vw,36px)] font-medium leading-[1.2]`}
          >
            A dinner a month with Lisbon founders and business owners who are who they say they are.
          </p>
          <p className="max-w-[700px] text-[19px] leading-[1.6] text-[#C9C6BE]">
            Olisipo is a small club, by application, for people who run companies. We meet once a
            month to learn from a guest, make real connections and do business together. Between
            dinners, the club lives on Beedero.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <a
              href="#apply"
              className="rounded-full bg-[#FFD43B] px-7 py-4 text-lg font-semibold text-[#111110] no-underline"
            >
              Apply to join
            </a>
            <span className="text-base text-[#C9C6BE]">
              First dinner in January 2027 · 10 founding seats, free
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-6 pt-16 sm:pt-24">
        <div className="flex flex-wrap gap-12">
          <div className="min-w-[280px] flex-1">
            <h2 className={`${spaceGrotesk.className} text-[40px] leading-[1.1]`}>Why a club</h2>
          </div>
          <div className="flex min-w-[280px] flex-[2] flex-col gap-4 text-[19px] leading-[1.6] text-[#2A2925]">
            <p>
              Running a company can be lonely, and most networking events are full of people selling
              something. Olisipo is the opposite: the same small group every month, people you get to
              know well enough to trust.
            </p>
            <p>
              That trust is the point. It turns a conversation into a partnership, a client, a
              supplier, a contract, a hire. Meaningful connections first; the business follows.
            </p>
            <p>
              Every member is verified on Beedero: their company is real and their role is confirmed.
              So when someone at the table says they can introduce you, you know who&apos;s talking.
            </p>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto flex max-w-[1160px] flex-col gap-10 px-6 pt-16 sm:pt-24">
        <h2 className={`${spaceGrotesk.className} text-[40px] leading-[1.1]`}>How joining works</h2>
        <div className="flex flex-wrap gap-6">
          {[
            {
              n: "01",
              title: "Apply",
              body: "Fill in the form below. It creates your Beedero profile, which is free and stays yours whatever happens.",
            },
            {
              n: "02",
              title: "We review it",
              body: "The club host reads every application and replies within a few days. We look for founders and business owners building something real, in or near Lisbon.",
            },
            {
              n: "03",
              title: "Come to dinner",
              body: "Once you're in, you see the club on Beedero: who's in it, the next dinner and its guest, and what everyone is working on.",
            },
          ].map((step) => (
            <div
              key={step.n}
              className="flex min-w-[260px] flex-1 flex-col gap-3 rounded-2xl bg-[#111110] p-8 text-[#F5F3EE]"
            >
              <span className={`${spaceGrotesk.className} text-xl font-bold text-[#FFD43B]`}>
                {step.n}
              </span>
              <h3 className="text-[22px]">{step.title}</h3>
              <p className="text-[17px] leading-[1.55] text-[#C9C6BE]">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="month" className="mx-auto flex max-w-[1160px] flex-col gap-10 px-6 pt-16 sm:pt-24">
        <div className="flex flex-col gap-3">
          <h2 className={`${spaceGrotesk.className} text-[40px] leading-[1.1]`}>
            What happens each month
          </h2>
          <p className="max-w-[720px] text-[19px] leading-[1.6] text-[#2A2925]">
            One dinner, and a few small habits around it that make it worth far more than a dinner.
          </p>
        </div>
        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {MONTH_ITEMS.map((item) => (
            <div key={item.title} className="flex flex-col gap-2.5 border-t-[3px] border-[#111110] pt-5">
              <h3 className="text-[21px]">{item.title}</h3>
              <p className="text-[17px] leading-[1.55] text-[#2A2925]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-6 pt-16 sm:pt-24">
        <div className="flex flex-wrap gap-12 rounded-3xl bg-[#111110] px-6 py-10 text-[#F5F3EE] sm:px-12 sm:py-14">
          <div className="flex min-w-[240px] flex-1 flex-col gap-3">
            <h2 className={`${spaceGrotesk.className} text-[40px] leading-[1.1] text-[#FFD43B]`}>
              Founding members
            </h2>
            <p className="text-lg leading-[1.55] text-[#C9C6BE]">
              The first 10 members shape how the club works.
            </p>
          </div>
          <ul className="flex min-w-[260px] flex-[2] flex-col gap-4 text-lg leading-[1.5]">
            {FOUNDING.map((item) => (
              <li key={item} className="flex gap-3">
                <CheckIcon />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-6 pt-16 sm:pt-24">
        <div className="flex flex-wrap items-start gap-12">
          {founder?.profile_picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={founder.profile_picture}
              alt={`${founder.full_name}, host of Olisipo`}
              width={200}
              height={200}
              className="size-[200px] rounded-full object-cover"
            />
          ) : (
            <div className="flex size-[200px] items-center justify-center rounded-full bg-[#111110] text-sm text-[#FFD43B]">
              Host
            </div>
          )}
          <div className="flex min-w-[260px] flex-1 flex-col gap-[18px]">
            <p className="text-[15px] font-semibold uppercase tracking-[0.12em]">Your host</p>
            <p className={`${spaceGrotesk.className} text-[26px] font-medium leading-[1.35]`}>
              Two thousand years ago, Olisipo was a port. Ships came up the Tagus with goods and news,
              and the city grew on the people who met at its tables.
            </p>
            <p className="text-lg leading-[1.6] text-[#2A2925]">
              I studied art history before I ever wrote a line of code, and I&apos;ve spent more than
              ten years building software in Lisbon, Luxembourg, the Netherlands and Germany. Looking
              back, the best things in that time never came from a pitch deck. They came from a
              conversation at a table, with someone who turned out to be exactly who they said they
              were.
            </p>
            <p className="text-lg leading-[1.6] text-[#2A2925]">
              Olisipo is that table, once a month. A place to learn something new, to be honest about
              what&apos;s hard, and to leave with people you&apos;ll want to work with for years.
            </p>
            <p className="text-[17px] text-[#2A2925]">
              José Cândido · Founder of Beedero ·{" "}
              <a href="https://www.linkedin.com/in/jvcandido" className="underline">
                LinkedIn
              </a>
              {founder?.handle ? (
                <>
                  {" · "}
                  <Link href={`/p/${founder.handle}`} className="underline">
                    Beedero
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        </div>
      </section>

      <section id="apply" className="mx-auto max-w-[1160px] px-6 pt-16 sm:pt-24">
        <div className="flex flex-wrap gap-12 rounded-3xl bg-[#111110] px-6 py-10 text-[#F5F3EE] sm:px-12 sm:py-14">
          <div className="flex min-w-[240px] flex-1 flex-col gap-4">
            <h2 className={`${spaceGrotesk.className} text-[40px] leading-[1.1] text-[#FFD43B]`}>
              Apply to Olisipo
            </h2>
            <p className="text-lg leading-[1.55] text-[#C9C6BE]">
              Takes two minutes. Your application creates your Beedero profile, so we can see who you
              are. If it&apos;s not a fit this time, the profile is still yours.
            </p>
            <p className="text-[15px] text-[#C9C6BE]">First dinner: January 2027 · Lisbon</p>
          </div>
          <div className="min-w-[260px] flex-[1.4]">
            <OlisipoApplyForm applied={applied === "1"} />
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto flex max-w-[880px] flex-col px-6 pt-16 sm:pt-24">
        <h2 className={`${spaceGrotesk.className} mb-6 text-[40px] leading-[1.1]`}>Questions</h2>
        {FAQ.map((item, index) => (
          <details
            key={item.q}
            className={`border-t border-[#111110] py-5 ${index === FAQ.length - 1 ? "border-b" : ""}`}
          >
            <summary className="cursor-pointer text-[19px] font-semibold">{item.q}</summary>
            <p className="mt-3 text-[17px] leading-[1.6] text-[#2A2925]">{item.a}</p>
          </details>
        ))}
      </section>

      <footer className="mt-16 bg-[#111110] text-[#C9C6BE] sm:mt-24">
        <div className="mx-auto flex max-w-[1160px] flex-wrap justify-between gap-4 px-6 py-10 text-[15px]">
          <span>
            Olisipo is a business club by{" "}
            <Link href="/" className="text-[#FFD43B]">
              Beedero
            </Link>
            .
          </span>
          <span>
            Questions:{" "}
            <a href={`mailto:${COMPANY.contactEmail}`} className="text-[#FFD43B]">
              {COMPANY.contactEmail}
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
