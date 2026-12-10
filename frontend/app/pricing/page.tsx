import Link from "next/link";

import { PublicHeader } from "@/components/PublicHeader";
import { jsonLdHtml } from "@/lib/json-ld";
import { getAccessToken, getRefreshToken } from "@/lib/session";
import { pageMetadata, SITE_URL } from "@/lib/site-metadata";

export const metadata = pageMetadata({
  title: "Pricing — free for now",
  description:
    "Beedero is free for now: people, startups and companies. No card, and nothing to pay.",
  path: "/pricing",
  keywords: [
    "Beedero pricing",
    "free professional network",
    "free for startups",
    "free for companies",
    "free for now",
  ],
});

const PERSONAL = [
  "Verified personal profile",
  "Organisation-confirmed roles",
  "Network discovery and messaging after connection",
  "Apply to jobs at verified startups and companies",
  "Co-founder matching as a person",
] as const;

const ORG_PLANS = [
  {
    kind: "startup",
    label: "Startup",
    plural: "startups",
    short: "Not incorporated yet",
    href: "/for-startups",
    description: "Verified by hand, because there is no company to look up yet.",
    extras: [
      "Co-founder roles and matching",
      "Private pre-seed ask for verified investors",
      "Weekly updates, events and jobs",
      "Keep history when you incorporate",
    ],
  },
  {
    kind: "company",
    label: "Company",
    // Spelled out because "company" + "s" is how the page used to say
    // "companys" to every visitor.
    plural: "companies",
    short: "Incorporated",
    href: "/for-companies",
    description:
      "Confirmed against its certidão permanente at the commercial registry. Portugal for now.",
    extras: [
      "Full fundraising rounds with data room",
      "Investor-confirmed track record",
      "Job posts that can state the equity on offer",
      "Verified page with Insights",
    ],
  },
] as const;

const QUESTIONS = [
  {
    q: "Startup or company?",
    a: "A startup hasn’t incorporated yet; a company has. When your startup becomes a company, confirm its certidão permanente in the workspace. The page keeps its history, and it stays free.",
  },
  {
    q: "Do I need a card?",
    a: "No. People, startups and companies are free for now, and there is nothing to fill in.",
  },
  {
    q: "Will it stay free?",
    a: "For now, yes. If that changes, we will say so before anyone is asked to pay.",
  },
] as const;

export default async function PricingPage() {
  const authed = Boolean((await getAccessToken()) || (await getRefreshToken()));
  const joinHref = authed ? "/feed" : "/register";

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: QUESTIONS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Beedero organisation plans",
    description: "Organisation workspaces on Beedero — free for now, for startups and companies.",
    brand: { "@type": "Brand", name: "Beedero" },
    offers: ORG_PLANS.map((plan) => ({
      "@type": "Offer",
      name: plan.label,
      price: "0.00",
      priceCurrency: "EUR",
      url: `${SITE_URL}${plan.href}`,
      description: `${plan.description} Free for now.`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(productJsonLd) }}
      />
      <main className="min-h-screen bg-[#070806] text-white">
        <PublicHeader current="/pricing" />

        <section className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-16">
          <h1 className="max-w-3xl text-[clamp(2.3rem,5.4vw,4rem)] font-black leading-[1.03] tracking-[-0.025em]">
            Pricing
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-white/65">
            Free for now. People, startups and companies — nothing to pay, and no card.
          </p>

          <div className="mt-8 grid gap-3 lg:grid-cols-[0.75fr_1.25fr]">
            <section className="border border-white/15 bg-white/5 p-7 sm:p-9">
              <p className="text-sm font-black text-beedero-yellow">People</p>
              <h2 className="mt-4 text-5xl font-black tracking-[-0.02em]">Free</h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-white/65">
                A personal account is free: profile, roles your organisation confirms, connections,
                messages and job applications.
              </p>
              <ul className="mt-9 space-y-3 border-t border-white/10 pt-6 text-sm">
                {PERSONAL.map((item) => (
                  <li className="flex gap-3" key={item}>
                    <span className="text-beedero-yellow">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href={joinHref}
                className="mt-10 inline-block rounded-full bg-beedero-yellow px-6 py-3.5 text-sm font-black text-beedero-black"
              >
                {authed ? "Enter Beedero" : "Join"}
              </Link>
              <p className="mt-4 text-xs text-white/40">
                Also see{" "}
                <Link href="/for-founders" className="text-beedero-yellow hover:underline">
                  founders
                </Link>{" "}
                and{" "}
                <Link href="/for-professionals" className="text-beedero-yellow hover:underline">
                  professionals
                </Link>
                .
              </p>
            </section>

            <div className="grid gap-3 sm:grid-cols-2">
              {ORG_PLANS.map((plan) => (
                <section
                  key={plan.kind}
                  className={
                    plan.kind === "company"
                      ? "border border-beedero-yellow bg-beedero-yellow p-7 text-beedero-black sm:p-8"
                      : "border border-white/15 bg-white/5 p-7 sm:p-8"
                  }
                >
                  <p
                    className={`text-sm font-black ${
                      plan.kind === "company" ? "text-beedero-black/70" : "text-beedero-yellow"
                    }`}
                  >
                    {plan.label} · {plan.short}
                  </p>
                  <h2 className="mt-4 flex flex-wrap items-baseline gap-x-2 font-black tracking-[-0.02em]">
                    <span className="text-5xl">Free</span>
                  </h2>
                  <p
                    className={`mt-1 text-sm font-bold ${
                      plan.kind === "company" ? "text-beedero-black/70" : "text-white/70"
                    }`}
                  >
                    for now
                  </p>
                  <p
                    className={`mt-4 text-sm leading-6 ${
                      plan.kind === "company" ? "text-beedero-black/70" : "text-white/65"
                    }`}
                  >
                    {plan.description}
                  </p>
                  <ul
                    className={`mt-6 space-y-2.5 border-t pt-5 text-sm ${
                      plan.kind === "company" ? "border-black/15" : "border-white/10"
                    }`}
                  >
                    {plan.extras.map((item) => (
                      <li className="flex gap-2" key={item}>
                        <span className="font-black">✓</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  {/* The card is where the kind is chosen, so it travels with
                      the link — the creation page arrives with it ticked. */}
                  <div className="mt-6 flex flex-col gap-2">
                    <Link
                      href={authed ? `/orgs/new?kind=${plan.kind}` : "/register"}
                      className={`inline-block self-start rounded-full px-5 py-3 text-sm font-black ${
                        plan.kind === "company"
                          ? "bg-beedero-black text-white"
                          : "bg-beedero-yellow text-beedero-black"
                      }`}
                    >
                      Create {plan.kind === "company" ? "a company" : "a startup"}
                    </Link>
                    <Link
                      href={plan.href}
                      className={`inline-block text-sm font-bold ${
                        plan.kind === "company"
                          ? "text-beedero-black underline decoration-2 underline-offset-4"
                          : "text-beedero-yellow hover:underline"
                      }`}
                    >
                      What {plan.plural} get
                    </Link>
                  </div>
                </section>
              ))}
            </div>
          </div>

          {/* Information, not a third button — the two cards above already
              carry the only CTA this page needs. */}
          <div className="mt-6 border border-white/10 bg-white/[0.03] px-6 py-5">
            <p className="text-sm font-black">Free for now.</p>
            <p className="mt-1 max-w-xl text-sm leading-6 text-white/55">
              People, startups and companies. No card, and nothing to pay.
            </p>
          </div>

          <div className="mt-16 grid gap-x-10 gap-y-8 border-t border-white/10 pt-10 md:grid-cols-2">
            {QUESTIONS.map((item) => (
              <div key={item.q}>
                <h3 className="text-base font-black">{item.q}</h3>
                <p className="mt-2 text-sm leading-6 text-white/60">{item.a}</p>
              </div>
            ))}
          </div>

          <p className="mt-12 text-sm text-white/45">
            Full conditions in the{" "}
            <Link href="/terms#subscriptions" className="underline">
              Terms
            </Link>
            .
          </p>
        </section>
      </main>
    </>
  );
}
