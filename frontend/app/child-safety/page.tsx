import type { Metadata } from "next";

import { LegalPageShell } from "@/components/LegalPageShell";
import { COMPANY } from "@/lib/legal-content";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = pageMetadata({
  title: "Child safety standards",
  description:
    "Beedero's standards against child sexual abuse and exploitation, and how to report it.",
  path: "/child-safety",
  index: false,
});

export default function ChildSafetyPage() {
  return (
    <LegalPageShell title="Child safety standards">
      <p>Last updated: 18 December 2026</p>
      <p>
        Beedero is a network for startups, operated by {COMPANY.name}. It is not a service for
        children. You must be at least 18 to create an account.
      </p>
      <p>
        Child sexual abuse and exploitation are prohibited. That includes child sexual abuse
        material, grooming, and any sexual content involving a person under 18.
      </p>

      <h2>What is not allowed</h2>
      <ul>
        <li>Child sexual abuse material, in any form.</li>
        <li>
          Sexual content involving anyone under 18, including fictional, drawn or generated
          images.
        </li>
        <li>Asking a minor for sexual content, or sexual conversation with a minor.</li>
        <li>Using Beedero to find, contact or exploit a child.</li>
      </ul>

      <h2>How to report it</h2>
      <p>
        Email{" "}
        <a href={`mailto:${COMPANY.contactEmail}`}>{COMPANY.contactEmail}</a> with the profile,
        post or message and what you saw. We read every report sent to that address.
      </p>
      <p>
        On the website, a post can be reported from the post menu, and a person can be reported
        or blocked from Find a co-founder. The Android and iOS apps do not yet have that control.
        Email is the way to report a child safety concern.
      </p>

      <h2>What we do with a report</h2>
      <p>
        We remove the content and suspend the account when a report is confirmed, and we keep
        what the law requires us to keep. Confirmed child sexual abuse material is reported to
        the competent authority. In Portugal that includes the Polícia Judiciária.
      </p>

      <h2>Contact</h2>
      <p>
        The person responsible for these standards is reached at{" "}
        <a href={`mailto:${COMPANY.contactEmail}`}>{COMPANY.contactEmail}</a>.
      </p>
    </LegalPageShell>
  );
}
