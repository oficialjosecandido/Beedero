import { apiRequest } from '@/lib/auth';
import { mediaUrl } from '@/lib/feed';

export type ConnectionStatus = 'none' | 'pending_sent' | 'pending_received' | 'connected';

export type PersonCard = {
  id: number;
  name: string;
  headline: string;
  handle: string | null;
  verified: boolean;
  city: string;
  picture: string | null;
  connection: ConnectionStatus;
};

export type OrgCard = {
  slug: string;
  name: string;
  oneLiner: string;
  kind: string;
  stage: string;
  sector: string;
  geo: string;
  logo: string | null;
  verified: boolean;
  fundraising: boolean;
  openToLoan: boolean;
};

export type PeoplePage = {
  items: PersonCard[];
  suggestions: PersonCard[];
  nextOffset: number | null;
};

export type OrgPage = {
  items: OrgCard[];
  nextOffset: number | null;
};

const STAGE: Record<string, string> = {
  idea: 'Idea',
  pre_seed: 'Pre-seed',
  seed: 'Seed',
  series_a: 'Series A',
  growth: 'Growth',
};

const SECTOR: Record<string, string> = {
  agrfood: 'Agri & food',
  ai: 'AI & data',
  climate: 'Climate & energy',
  consumer: 'Consumer',
  deeptech: 'Deeptech & hardware',
  edtech: 'Edtech',
  fintech: 'Fintech',
  health: 'Health & biotech',
  marketplace: 'Marketplace',
  media: 'Media & gaming',
  mobility: 'Mobility & transport',
  proptech: 'Proptech',
  software: 'Software',
  travel: 'Travel & hospitality',
  other: 'Other',
};

const GEO: Record<string, string> = {
  portugal: 'Portugal',
  europe: 'Europe',
  north_america: 'North America',
  latin_america: 'Latin America',
  remote: 'Remote',
};

const KIND: Record<string, string> = {
  startup: 'Startup',
  company: 'Company',
};

export function orgMeta(org: OrgCard): string {
  return [KIND[org.kind] ?? '', STAGE[org.stage] ?? '', org.sector ? SECTOR[org.sector] ?? org.sector : '', GEO[org.geo] ?? '']
    .filter(Boolean)
    .join(' · ');
}

async function readDetail(response: Response): Promise<{ detail: string; code?: string }> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { detail?: unknown; code?: string };
    const detail =
      typeof body.detail === 'string'
        ? body.detail
        : Array.isArray(body.detail) && typeof body.detail[0] === 'string'
          ? body.detail[0]
          : text.slice(0, 180) || `HTTP ${response.status}`;
    return { detail, code: body.code };
  } catch {
    return { detail: text.slice(0, 180) || `HTTP ${response.status}` };
  }
}

function asStatus(value: unknown): ConnectionStatus {
  if (value === 'pending_sent' || value === 'pending_received' || value === 'connected') return value;
  return 'none';
}

function asPerson(raw: {
  id: number;
  name?: string;
  headline?: string;
  handle?: string | null;
  is_verified?: boolean;
  city?: string;
  profile_picture?: string | null;
  connection_status?: string;
}): PersonCard {
  return {
    id: raw.id,
    name: raw.name?.trim() || 'Someone',
    headline: raw.headline?.trim() ?? '',
    handle: raw.handle ?? null,
    verified: Boolean(raw.is_verified),
    city: raw.city?.trim() ?? '',
    picture: mediaUrl(raw.profile_picture),
    connection: asStatus(raw.connection_status),
  };
}

function asOrg(raw: {
  slug: string;
  name?: string;
  one_liner?: string;
  kind?: string;
  stage?: string;
  sector?: string;
  geo?: string;
  logo?: string | null;
  is_verified?: boolean;
  is_fundraising?: boolean;
  open_to_loan?: boolean;
}): OrgCard {
  return {
    slug: raw.slug,
    name: raw.name?.trim() || 'Organisation',
    oneLiner: raw.one_liner?.trim() ?? '',
    kind: raw.kind ?? '',
    stage: raw.stage ?? '',
    sector: raw.sector ?? '',
    geo: raw.geo ?? '',
    logo: mediaUrl(raw.logo),
    verified: Boolean(raw.is_verified),
    fundraising: Boolean(raw.is_fundraising),
    openToLoan: Boolean(raw.open_to_loan),
  };
}

export async function searchPeople(options: {
  q?: string;
  city?: string;
  offset?: number;
}): Promise<PeoplePage | { detail: string }> {
  const params = new URLSearchParams();
  if (options.q) params.set('q', options.q);
  if (options.city) params.set('city', options.city);
  if (options.offset) params.set('offset', String(options.offset));
  const query = params.toString();
  let response: Response;
  try {
    response = await apiRequest(`/discovery/people/${query ? `?${query}` : ''}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return readDetail(response);
  const body = (await response.json()) as {
    items?: Parameters<typeof asPerson>[0][];
    suggestions?: Parameters<typeof asPerson>[0][];
    next_offset?: number | null;
  };
  const items = (body.items ?? []).map(asPerson);
  console.log(`[beedero] discover people: 200 count=${items.length}`);
  return {
    items,
    suggestions: (body.suggestions ?? []).map(asPerson),
    nextOffset: body.next_offset ?? null,
  };
}

export async function searchOrgs(options: {
  q?: string;
  offset?: number;
}): Promise<OrgPage | { detail: string }> {
  const params = new URLSearchParams();
  if (options.q) params.set('q', options.q);
  if (options.offset) params.set('offset', String(options.offset));
  const query = params.toString();
  let response: Response;
  try {
    response = await apiRequest(`/discovery/${query ? `?${query}` : ''}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return readDetail(response);
  const body = (await response.json()) as {
    items?: Parameters<typeof asOrg>[0][];
    next_offset?: number | null;
  };
  const items = (body.items ?? []).map(asOrg);
  console.log(`[beedero] discover orgs: 200 count=${items.length}`);
  return { items, nextOffset: body.next_offset ?? null };
}

export async function sendConnection(recipientId: number): Promise<{ ok: true } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest('/connections/requests/', {
      method: 'POST',
      body: { recipient_id: recipientId, note: '' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return readDetail(response);
  return { ok: true };
}

export async function followOrg(slug: string): Promise<{ ok: true } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(`/orgs/${slug}/follow/`, { method: 'POST' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return readDetail(response);
  return { ok: true };
}
