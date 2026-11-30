import { apiRequest } from '@/lib/auth';
import { mediaUrl } from '@/lib/feed';

export type Person = {
  id: number;
  name: string;
  handle: string | null;
  headline: string;
  picture: string | null;
};

export type ConnectionRequest = {
  id: number;
  person: Person;
  note: string;
};

export type Connection = {
  id: number;
  person: Person;
};

export type FollowedOrg = {
  slug: string;
  name: string;
  logo: string | null;
};

export type Job = {
  id: number;
  title: string;
  description: string;
  orgName: string;
  orgVerified: boolean;
  engagement: string;
  location: string;
  skills: string[];
};

export type Notice = {
  id: number;
  title: string;
  body: string;
  read: boolean;
};

export type Builder = {
  id: number;
  name: string;
  headline: string;
  picture: string | null;
  pitch: string;
  lookingFor: string;
  commitment: string;
};

export type CofounderMatch = {
  id: number;
  name: string;
  headline: string;
  picture: string | null;
  outcome: string;
};

async function fail(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as Record<string, unknown>;
    if (typeof body.detail === 'string') return body.detail;
    for (const value of Object.values(body)) {
      if (typeof value === 'string') return value;
      if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    }
  } catch {
    // not JSON
  }
  return text.slice(0, 180) || `HTTP ${response.status}`;
}

async function get(path: string): Promise<Response | { detail: string }> {
  try {
    return await apiRequest(path);
  } catch (err) {
    return { detail: err instanceof Error ? err.message : 'network' };
  }
}

function person(raw: {
  id: number;
  name?: string;
  handle?: string | null;
  headline?: string;
  profile_picture?: string | null;
} | undefined): Person {
  return {
    id: raw?.id ?? 0,
    name: raw?.name?.trim() || 'Someone',
    handle: raw?.handle ?? null,
    headline: raw?.headline?.trim() ?? '',
    picture: mediaUrl(raw?.profile_picture),
  };
}

export async function loadNetwork(): Promise<
  | { requests: ConnectionRequest[]; sent: ConnectionRequest[]; connections: Connection[]; following: FollowedOrg[] }
  | { detail: string }
> {
  const [pending, sent, connections, following] = await Promise.all([
    get('/connections/requests/pending/'),
    get('/connections/requests/sent/'),
    get('/network/connections/'),
    get('/network/following/'),
  ]);
  for (const response of [pending, sent, connections, following]) {
    if ('detail' in response) return response;
    if (!response.ok) return { detail: await fail(response) };
  }
  const pendingBody = (await (pending as Response).json()) as {
    items?: { id: number; requester?: Parameters<typeof person>[0]; note?: string }[];
  };
  const sentBody = (await (sent as Response).json()) as {
    items?: { id: number; recipient?: Parameters<typeof person>[0]; note?: string }[];
  };
  const connectionBody = (await (connections as Response).json()) as {
    items?: { connection_id: number; user?: Parameters<typeof person>[0] }[];
  };
  const followBody = (await (following as Response).json()) as {
    items?: { target?: { slug?: string; name?: string; logo?: string | null } }[];
  };
  return {
    requests: (pendingBody.items ?? []).map((item) => ({
      id: item.id,
      person: person(item.requester),
      note: item.note?.trim() ?? '',
    })),
    sent: (sentBody.items ?? []).map((item) => ({
      id: item.id,
      person: person(item.recipient),
      note: item.note?.trim() ?? '',
    })),
    connections: (connectionBody.items ?? []).map((item) => ({
      id: item.connection_id,
      person: person(item.user),
    })),
    following: (followBody.items ?? []).map((item) => ({
      slug: item.target?.slug ?? '',
      name: item.target?.name?.trim() || 'Organisation',
      logo: mediaUrl(item.target?.logo),
    })),
  };
}

async function post(path: string, body?: unknown): Promise<{ ok: true } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(path, { method: 'POST', body });
  } catch (err) {
    return { detail: err instanceof Error ? err.message : 'network' };
  }
  if (!response.ok) return { detail: await fail(response) };
  return { ok: true };
}

export function acceptRequest(id: number) {
  return post(`/connections/requests/${id}/accept/`);
}

export function declineRequest(id: number) {
  return post(`/connections/requests/${id}/decline/`);
}

export function withdrawRequest(id: number) {
  return post(`/connections/requests/${id}/withdraw/`);
}

export async function loadJobs(q: string): Promise<{ items: Job[]; total: number } | { detail: string }> {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  const response = await get(`/jobs/${query}`);
  if ('detail' in response) return response;
  if (!response.ok) return { detail: await fail(response) };
  const body = (await response.json()) as {
    total?: number;
    items?: {
      id: number;
      title?: string;
      description?: string;
      engagement_type?: string;
      location_type?: string;
      location_city?: string;
      skills?: string[];
      org?: { name?: string; is_verified?: boolean };
    }[];
  };
  return {
    total: body.total ?? body.items?.length ?? 0,
    items: (body.items ?? []).map((job) => ({
      id: job.id,
      title: job.title?.trim() || 'Role',
      description: job.description?.trim() ?? '',
      orgName: job.org?.name?.trim() || 'Organisation',
      orgVerified: Boolean(job.org?.is_verified),
      engagement: (job.engagement_type ?? '').replace(/_/g, ' '),
      location: [job.location_city, (job.location_type ?? '').replace(/_/g, ' ')].filter(Boolean).join(' · '),
      skills: job.skills ?? [],
    })),
  };
}

export function applyToJob(id: number, note: string) {
  return post(`/jobs/${id}/apply/`, { note, external_link: '' });
}

export async function loadNotices(): Promise<{ items: Notice[]; unread: number } | { detail: string }> {
  const response = await get('/notifications/');
  if ('detail' in response) return response;
  if (!response.ok) return { detail: await fail(response) };
  const body = (await response.json()) as {
    unread_count?: number;
    items?: { id: number; title?: string; body?: string; read?: boolean }[];
  };
  return {
    unread: body.unread_count ?? 0,
    items: (body.items ?? []).map((item) => ({
      id: item.id,
      title: item.title?.trim() || 'Notification',
      body: item.body?.trim() ?? '',
      read: Boolean(item.read),
    })),
  };
}

export function markNoticesRead(ids?: number[]) {
  return post('/notifications/mark-read/', ids ? { ids } : {});
}

function builder(raw: {
  id: number;
  name?: string;
  headline?: string;
  profile_picture?: string | null;
  idea_pitch?: string;
  looking_for?: string[];
  commitment_label?: string;
}): Builder {
  return {
    id: raw.id,
    name: raw.name?.trim() || 'Someone',
    headline: raw.headline?.trim() ?? '',
    picture: mediaUrl(raw.profile_picture),
    pitch: raw.idea_pitch?.trim() ?? '',
    lookingFor: (raw.looking_for ?? []).join(', '),
    commitment: raw.commitment_label?.trim() ?? '',
  };
}

export async function loadCofounder(): Promise<
  | { active: boolean; deck: Builder[]; candidates: Builder[]; matches: CofounderMatch[] }
  | { detail: string }
> {
  const [deck, candidates, matches] = await Promise.all([
    get('/cofounder/deck/'),
    get('/cofounder/candidates/'),
    get('/cofounder/matches/'),
  ]);
  for (const response of [deck, candidates, matches]) {
    if ('detail' in response) return response;
    if (!response.ok) return { detail: await fail(response) };
  }
  const deckBody = (await (deck as Response).json()) as {
    active?: boolean;
    cards?: Parameters<typeof builder>[0][];
  };
  const candidateBody = (await (candidates as Response).json()) as {
    results?: { other?: Parameters<typeof builder>[0] }[];
  };
  const matchBody = (await (matches as Response).json()) as {
    results?: { id: number; outcome_label?: string; other?: Parameters<typeof builder>[0] }[];
  };
  return {
    active: Boolean(deckBody.active),
    deck: (deckBody.cards ?? []).map(builder),
    candidates: (candidateBody.results ?? []).map((item) => builder(item.other ?? { id: 0 })),
    matches: (matchBody.results ?? []).map((item) => {
      const other = builder(item.other ?? { id: 0 });
      return { id: item.id, name: other.name, headline: other.headline, picture: other.picture, outcome: item.outcome_label?.trim() || 'Matched' };
    }),
  };
}

export function sendInterest(targetId: number, liked: boolean) {
  return post('/cofounder/interest/', { target_id: targetId, liked });
}
