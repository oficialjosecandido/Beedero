import * as SecureStore from 'expo-secure-store';

import { COUNTRIES } from '@/lib/countries';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
const FIREBASE_API_KEY = process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '';

const ACCESS_KEY = 'beedero.access';
const REFRESH_KEY = 'beedero.refresh';

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function randomState(): string {
  // 32 hex chars, the shape the API requires. Math.random is enough: this
  // value only pairs the email with the link, it is not a secret.
  let hex = '';
  for (let i = 0; i < 32; i += 1) hex += Math.floor(Math.random() * 16).toString(16);
  return hex;
}

export function authErrorMessage(code: string): string {
  const messages: Record<string, string> = {
    unconfigured: 'Sign-in is not available right now. Please try again shortly.',
    network: 'Could not reach the sign-in service. Please try again.',
    CONFIGURATION_NOT_FOUND: 'Sign-in is not available right now. Please try again shortly.',
    OPERATION_NOT_ALLOWED: 'Sign-in is not available right now. Please try again shortly.',
    INVALID_EMAIL: 'That does not look like a valid email address.',
    INVALID_OOB_CODE: 'That sign-in link is no longer valid. It may already have been used.',
    EXPIRED_OOB_CODE: 'That sign-in link has expired. Request a new one.',
    USER_DISABLED: 'This account has been disabled. Contact us if you think that is a mistake.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Wait a few minutes and try again.',
    invalid_code: 'That code is not right, or it has expired. Ask for a new one.',
  };
  return messages[code] ?? 'Sign-in failed. Please request a new code.';
}

async function apiPost(path: string, body: Record<string, string>): Promise<Response> {
  if (!API_URL) throw new Error('unconfigured');
  try {
    return await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('network');
  }
}

function codeFrom(status: number, detail: string): string {
  if (status === 429) return 'TOO_MANY_ATTEMPTS_TRY_LATER';
  if (status === 400 && detail) return detail;
  return 'unconfigured';
}

/** Emails the 6-digit code. Same endpoint as the website. */
export async function sendSignInCode(email: string): Promise<void> {
  const response = await apiPost('/auth/signin-link/', {
    email,
    state: randomState(),
    next: '/feed',
  });
  if (response.ok) return;
  let detail = '';
  try {
    const body = (await response.json()) as { detail?: string };
    detail = body.detail ?? '';
  } catch {
    detail = '';
  }
  throw new Error(codeFrom(response.status, detail));
}

/** Turns the 6 digits into a Firebase session and stores it on the device. */
export async function verifySignInCode(email: string, code: string): Promise<void> {
  const digits = code.replace(/\D/g, '');
  if (digits.length !== 6) throw new Error('invalid_code');

  const response = await apiPost('/auth/signin-code/verify/', { email, code: digits });
  let oobCode = '';
  let detail = '';
  try {
    const body = (await response.json()) as { oobCode?: string; detail?: string };
    oobCode = body.oobCode ?? '';
    detail = body.detail ?? '';
  } catch {
    oobCode = '';
  }
  if (!response.ok) throw new Error(codeFrom(response.status, detail));
  if (!oobCode) throw new Error('unconfigured');
  if (!FIREBASE_API_KEY) throw new Error('unconfigured');

  let firebase: Response;
  try {
    firebase = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithEmailLink?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, oobCode }),
      },
    );
  } catch {
    throw new Error('network');
  }

  const payload = (await firebase.json()) as {
    idToken?: string;
    refreshToken?: string;
    error?: { message?: string };
  };
  if (!firebase.ok) {
    const message = payload.error?.message ?? 'unknown';
    throw new Error(message.split(/[\s:]/)[0] || 'unknown');
  }
  if (!payload.idToken || !payload.refreshToken) throw new Error('unconfigured');

  await SecureStore.setItemAsync(ACCESS_KEY, payload.idToken);
  await SecureStore.setItemAsync(REFRESH_KEY, payload.refreshToken);
  console.log('[beedero] sign-in: tokens stored');
}

const SECURE_TOKEN = 'https://securetoken.googleapis.com/v1/token';

/** Trades the stored refresh token for a new ID token. Same call as the website. */
async function refreshSession(): Promise<string | null> {
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!refresh || !FIREBASE_API_KEY) {
    console.log('[beedero] profile: no refresh token stored');
    return null;
  }
  let response: Response;
  try {
    response = await fetch(`${SECURE_TOKEN}?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refresh)}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] profile: refresh failed (${message})`);
    return null;
  }
  const body = (await response.json().catch(() => null)) as {
    id_token?: string;
    refresh_token?: string;
  } | null;
  if (!response.ok || !body?.id_token) {
    console.log(`[beedero] profile: refresh HTTP ${response.status}`);
    if (response.status === 400 || response.status === 401) await clearSession();
    return null;
  }
  await SecureStore.setItemAsync(ACCESS_KEY, body.id_token);
  if (body.refresh_token) await SecureStore.setItemAsync(REFRESH_KEY, body.refresh_token);
  console.log('[beedero] profile: token refreshed');
  return body.id_token;
}

async function clearSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY).catch(() => undefined),
    SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => undefined),
  ]);
}

/** Opens the app straight in when a previous sign-in is still on the device. */
export async function restoreSession(): Promise<boolean> {
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY);
  const access = await SecureStore.getItemAsync(ACCESS_KEY);
  if (!refresh && !access) return false;
  if (refresh) {
    const next = await refreshSession();
    if (next) {
      console.log('[beedero] session restored');
      return true;
    }
    const stillThere = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!stillThere && !(await SecureStore.getItemAsync(ACCESS_KEY))) return false;
  }
  console.log('[beedero] session kept');
  return true;
}

export type ProfileLink = { label: string; url: string };

export type ProfileRecord = {
  id: string;
  title: string;
  place: string;
  when: string;
};

export type LoadedProfile = {
  ok: true;
  email: string;
  name: string;
  nameLocked: boolean;
  headline: string;
  bio: string;
  city: string;
  country: string;
  location: string;
  site: string | null;
  picture: string | null;
  handle: string | null;
  records: ProfileRecord[];
};

export type ProfileLoad = LoadedProfile | { ok: false; status: number; detail: string };

type MeBody = {
  email?: string;
  detail?: string;
  investor_profile?: {
    full_name?: string;
    headline?: string;
    bio?: string;
    city?: string;
    country?: string;
    handle?: string | null;
    profile_picture?: string | null;
    links?: ProfileLink[];
  } | null;
  memberships?: {
    id?: number;
    org_name?: string;
    role_label?: string;
    title?: string;
    started_on?: string;
    ended_on?: string | null;
  }[];
};

type ExperienceBody = {
  id?: number;
  org_name?: string;
  role?: string;
  started_on?: string;
  ended_on?: string | null;
};

function monthYear(value: string): string {
  const [year, month] = value.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const label = names[Number(month) - 1];
  return year && label ? `${label} ${year}` : value;
}

function span(start?: string, end?: string | null): string {
  if (!start) return '';
  return `${monthYear(start)} — ${end ? monthYear(end) : 'Present'}`;
}

function countryName(code?: string): string {
  if (!code) return '';
  return COUNTRIES.find(([value]) => value === code.toUpperCase())?.[1] ?? code;
}

function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const origin = API_URL.replace(/\/api$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

function siteOf(links: ProfileLink[] | undefined): string | null {
  const link = links?.find((item) => item.url || item.label);
  if (!link) return null;
  if (link.label && !/^https?:/i.test(link.label)) return link.label;
  try {
    return new URL(link.url).hostname.replace(/^www\./, '');
  } catch {
    return link.label || null;
  }
}

/** Authenticated call. Renews an expired Firebase token once. */
export async function apiRequest(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<Response> {
  const method = options.method ?? 'GET';
  const run = (token: string) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

  let token = await SecureStore.getItemAsync(ACCESS_KEY);
  if (!token) token = await refreshSession();
  if (!token) throw new Error('no session');

  console.log(`[beedero] ${method} ${API_URL}${path}`);
  let response = await run(token);
  if (response.status === 401) {
    console.log('[beedero] 401, refreshing token');
    const next = await refreshSession();
    if (next) response = await run(next);
  }
  return response;
}

/** GET /auth/me/ and the professional record. Renews an expired Firebase token once. */
export async function loadMyProfile(): Promise<ProfileLoad> {
  if (!API_URL) {
    console.log('[beedero] profile: API url is empty');
    return { ok: false, status: 0, detail: 'API url is empty' };
  }

  let response: Response;
  try {
    response = await apiRequest('/auth/me/');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] profile: request failed (${message})`);
    return { ok: false, status: 0, detail: message };
  }

  const text = await response.text();
  let body: MeBody | null = null;
  try {
    body = JSON.parse(text) as MeBody;
  } catch {
    body = null;
  }

  if (!response.ok || !body) {
    const detail = typeof body?.detail === 'string' ? body.detail : text.slice(0, 180) || 'empty body';
    console.log(`[beedero] profile: ${response.status} ${detail}`);
    return { ok: false, status: response.status, detail };
  }

  const profile = body.investor_profile;
  const name = profile?.full_name?.trim() || body.email || '';
  console.log(`[beedero] profile: 200 email=${body.email ?? '—'} name=${name || '—'}`);

  let experiences: ExperienceBody[] = [];
  try {
    const experienceResponse = await apiRequest('/experience/');
    if (experienceResponse.ok) {
      experiences = (await experienceResponse.json()) as ExperienceBody[];
    } else {
      console.log(`[beedero] profile: experience HTTP ${experienceResponse.status}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] profile: experience failed (${message})`);
  }

  const dated = [
    ...(body.memberships ?? []).map((item) => ({
      id: `membership-${item.id}`,
      title: item.title?.trim() || item.role_label || 'Member',
      place: item.org_name ?? '',
      when: span(item.started_on, item.ended_on),
      sort: item.started_on ?? '',
    })),
    ...experiences.map((item) => ({
      id: `experience-${item.id}`,
      title: item.role?.trim() || 'Experience',
      place: item.org_name ?? '',
      when: span(item.started_on, item.ended_on),
      sort: item.started_on ?? '',
    })),
  ].sort((a, b) => (a.sort < b.sort ? 1 : -1));
  const records: ProfileRecord[] = dated.map(({ id, title, place, when }) => ({ id, title, place, when }));

  const location = [profile?.city, countryName(profile?.country)].filter(Boolean).join(', ');

  return {
    ok: true,
    email: body.email ?? '',
    name,
    nameLocked: Boolean(profile?.full_name?.trim()),
    headline: profile?.headline?.trim() ?? '',
    bio: profile?.bio?.trim() ?? '',
    city: profile?.city?.trim() ?? '',
    country: profile?.country?.trim().toUpperCase() ?? '',
    location,
    site: siteOf(profile?.links),
    picture: mediaUrl(profile?.profile_picture),
    handle: profile?.handle ?? null,
    records,
  };
}

function messageFrom(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;
  for (const value of Object.values(record)) {
    if (typeof value === 'string') return value;
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  }
  return fallback;
}

/** PUT /investors/me/ — the same fields the website saves from Edit profile. */
export async function saveMyProfile(fields: {
  fullName?: string;
  headline: string;
  city: string;
  country: string;
  bio: string;
}): Promise<{ ok: true } | { detail: string }> {
  const body: Record<string, string> = {
    headline: fields.headline.trim().slice(0, 200),
    city: fields.city.trim().slice(0, 80),
    country: fields.country.trim().slice(0, 2).toUpperCase(),
    bio: fields.bio.trim().slice(0, 2600),
  };
  if (fields.fullName?.trim()) body.full_name = fields.fullName.trim().slice(0, 200);

  let response: Response;
  try {
    response = await apiRequest('/investors/me/', { method: 'PUT', body });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (response.ok) return { ok: true };
  const text = await response.text();
  try {
    return { detail: messageFrom(JSON.parse(text), text.slice(0, 180) || `HTTP ${response.status}`) };
  } catch {
    return { detail: text.slice(0, 180) || `HTTP ${response.status}` };
  }
}
