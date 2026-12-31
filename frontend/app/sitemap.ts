import type { MetadataRoute } from "next";

import { publicFetch } from "@/lib/api";
import { SITE_URL } from "@/lib/site-metadata";

type SitemapPayload = {
  orgs: { slug: string; lastmod: string }[];
  people: { handle: string; lastmod: string }[];
  verify: { slug: string; lastmod: string }[];
  jobs: { id: number; lastmod: string }[];
};

/**
 * Rendered on every request, never cached.
 *
 * A sitemap route is a cached Route Handler by default, and this one got stuck:
 * for two months beedero.com/sitemap.xml served an entry generated before the
 * November routing change — eleven URLs, `/cases` among them (deleted, now a
 * 308), and not one person or organisation page. Repeated requests answered
 * `x-nextjs-cache: HIT` against a build that had long since moved on, on the
 * App Service hostname as well as the apex domain, so a stale cache entry on
 * the server was outliving the deploys meant to replace it.
 *
 * Googlebot asks for this file a handful of times a day, so rendering it per
 * request costs one API call for something that cannot silently go out of date
 * again. The trade is that an API outage drops the sitemap to the static
 * marketing URLs below for as long as it lasts, instead of serving the last
 * good copy — which is the better failure of the two: an incomplete sitemap
 * repairs itself on the next crawl, a wrong one doesn't.
 */
export const dynamic = "force-dynamic";

function staticEntries(lastModified: Date): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/for-founders`, lastModified, changeFrequency: "monthly", priority: 0.95 },
    { url: `${SITE_URL}/for-professionals`, lastModified, changeFrequency: "monthly", priority: 0.95 },
    { url: `${SITE_URL}/for-startups`, lastModified, changeFrequency: "monthly", priority: 0.95 },
    { url: `${SITE_URL}/for-companies`, lastModified, changeFrequency: "monthly", priority: 0.95 },
    { url: `${SITE_URL}/pricing`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE_URL}/olisipo`, lastModified, changeFrequency: "monthly", priority: 0.85 },
    { url: `${SITE_URL}/startups`, lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${SITE_URL}/jobs`, lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${SITE_URL}/register`, lastModified, changeFrequency: "monthly", priority: 0.85 },
    { url: `${SITE_URL}/faq`, lastModified, changeFrequency: "monthly", priority: 0.75 },
    // Public test dashboard for Lighthouse / SEO audits (no backend seed).
    { url: `${SITE_URL}/lighthouse-demo`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/cookies`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/disputes`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/about`, lastModified, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/legal-information`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    // Required by Google Play for the mobile app, and public either way.
    { url: `${SITE_URL}/child-safety`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.2 },
  ];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const entries = staticEntries(lastModified);

  try {
    // `0` = uncached, matching the route above. Left to default (300s) the
    // fetch cache would be the second place a stale list could hide.
    const data = await publicFetch<SitemapPayload>("/public/sitemap/", 0);

    for (const org of data.orgs) {
      entries.push({
        url: `${SITE_URL}/o/${org.slug}`,
        lastModified: org.lastmod,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    for (const person of data.people) {
      entries.push({
        url: `${SITE_URL}/p/${person.handle}`,
        lastModified: person.lastmod,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    // Open roles only, and the backend keeps it that way: a job lives seven
    // days, so this is the one part of the sitemap that is mostly churn. The
    // high priority is deliberate — a role has a week to be found before it
    // expires, unlike a company profile, which can wait for the next crawl.
    for (const job of data.jobs ?? []) {
      entries.push({
        url: `${SITE_URL}/jobs/${job.id}`,
        lastModified: job.lastmod,
        changeFrequency: "daily",
        priority: 0.9,
      });
    }

    for (const verify of data.verify) {
      entries.push({
        url: `${SITE_URL}/verify/${verify.slug}`,
        lastModified: verify.lastmod,
        changeFrequency: "monthly",
        priority: 0.6,
      });
    }
  } catch {
    // Fall back to static marketing URLs if the API is unreachable during build.
  }

  return entries;
}
