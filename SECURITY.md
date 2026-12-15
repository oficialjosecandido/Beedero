# Security policy

Beedero is a public repository running a live product. If you have found a way
to read, change or destroy data that is not yours, we want to hear about it
before anyone else does.

## Reporting a vulnerability

**Use GitHub's private vulnerability reporting** — the "Report a vulnerability"
button under the Security tab. It opens a private advisory that only the
maintainers can read, and it keeps the report, the fix and the disclosure in
one place.

If that is unavailable to you, email **jose@afterburnertek.com** with
`SECURITY` in the subject. Please do not open a public issue for a
vulnerability.

A useful report says what you did, what happened, and what an attacker gets out
of it. A proof of concept against your own account is worth more than a scanner
screenshot.

## What to expect

- An acknowledgement within two working days.
- An assessment — whether we can reproduce it, and how severe we think it is —
  within a week.
- Credit in the advisory when the fix ships, unless you would rather not be
  named.

We do not run a paid bug bounty.

## Testing rules

Please stay inside these while you look:

- **Use your own accounts and your own organisations.** Create as many as you
  need. Do not read, modify or delete another person's data, and do not use an
  account you have been given access to for another purpose.
- **No denial of service**, no load or stress testing, no spam to real users
  through the messaging, connection-request or invitation features.
- **Stop at proof.** Once you can show that a flaw exists, do not go further
  into the data it exposes. If you have already seen personal data, say so in
  the report and delete your copy.
- **No social engineering** of Beedero users, customers or staff, and no
  physical attacks on infrastructure.

Work that follows these rules is work we will not pursue legally.

## In scope

- `beedero.com` and the Next.js application in `frontend/`.
- The API at `beedero-api.azurewebsites.net` and the Django application in
  `backend/`.
- The mobile app in `mobile/`.

Authorization and tenancy are the areas we care most about: the API enforces
row-level security per organisation, so anything that reads across that
boundary — another organisation's members, jobs, applications, data room,
billing, or another person's private profile fields, messages or co-founder
activity — is a serious finding even when the data looks unimportant.

## Out of scope

- Findings from automated scanners with no demonstrated impact, including
  missing headers, cookie flags on non-session cookies, and version
  fingerprinting.
- Missing rate limits on endpoints that already have one, or rate limits you
  consider too generous, without a concrete abuse scenario.
- Anything requiring a rooted or jailbroken device, a malicious app already
  installed, or physical access to an unlocked phone.
- Vulnerabilities in third-party services we depend on (Firebase, Stripe,
  Azure) — report those to them. We do want to hear about *our* misuse of one.
- The public Firebase Web API key and the `EXPO_PUBLIC_*` values in the mobile
  app. These identify the project and are meant to be public; the credentials
  that verify tokens never leave the server.
