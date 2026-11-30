/** Same sentences as the website home page. */

export const ONE_LINER =
  'Beedero is a network for startups where companies, teams and investors are verified.';

export const REGISTRY_SCOPE =
  'Company verification currently works for companies registered in Portugal.';

export const BETA_STATUS =
  'Beedero is in beta. The first startups are setting up their pages now, so there is not much here yet — that is the honest state of it rather than a soft launch.';

export const CONTACT_EMAIL = 'jose@afterburnertek.com';

export const FOUNDER_NOTE = {
  name: 'José Cândido',
  role: 'Founder',
  body: "Many times I've seen LinkedIn profiles that are not true to the person, and companies claiming to be something they are not. That is why I built Beedero. It is a work in progress, and it needs people on it — not an AI tool — to be worth anything.",
  linkedin: 'https://www.linkedin.com/in/jvcandido',
} as const;

export const WHAT_WORKS = [
  {
    title: 'A profile your employer signs off',
    body: 'Add a role and the organisation confirms it. Anything unconfirmed says so on the page, so nobody has to take your word for it.',
  },
  {
    title: 'A page that can be looked up',
    body: 'A company is checked against its certidão permanente at the commercial registry. A startup with no company yet is verified by hand.',
  },
  {
    title: 'A round investors see and nobody else does',
    body: 'Your ask, valuation, data room and cap table go only to investors we have verified. Nothing of it is public.',
  },
] as const;
