import { apiRequest } from '@/lib/auth';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');

export type FeedAuthor = {
  id: number;
  name: string;
  handle?: string | null;
  headline?: string;
  profile_picture?: string | null;
};

export type FeedOrg = {
  slug: string;
  name: string;
  logo?: string | null;
};

export type ReactionCounts = {
  like: number;
  insight: number;
  congrats: number;
};

export type FeedItem = {
  id: number;
  type: 'org' | 'person';
  org?: FeedOrg | null;
  author?: FeedAuthor | null;
  kind: string;
  value: {
    title?: string;
    body?: string;
    image?: string | null;
    occurred_at?: string;
    ends_at?: string | null;
  };
  reaction_count: number;
  reaction_counts: ReactionCounts;
  comment_count: number;
  viewer_reaction: string | null;
  viewer_has_commented?: boolean;
  is_suggested?: boolean;
  created_at?: string;
};

export type FeedComment = {
  id: number;
  author_name: string;
  author_profile_picture?: string | null;
  body: string;
  created_at: string;
};

export type LinkPreview = {
  url: string;
  title: string;
  description: string;
  image_url: string;
  site_name: string;
};

export type Viewer = {
  name: string;
  picture: string | null;
  postedToday: boolean;
};

const URL_RE = /https?:\/\/[^\s<>"']+/;
const TRAILING_PUNCTUATION_RE = /[).,;:!?\]}'"]+$/;

export function extractFirstUrl(body: string | null | undefined): string | null {
  if (!body) return null;
  const match = URL_RE.exec(body);
  if (!match) return null;
  return match[0].replace(TRAILING_PUNCTUATION_RE, '') || null;
}

export function greetingFor(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return first ? `${hello}, ${first}.` : `${hello}.`;
}

export function titleFromBody(text: string): string {
  const firstLine = text.trim().split(/\n/)[0] ?? '';
  if (!firstLine) return 'Update';
  return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const origin = API_URL.replace(/\/api$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Short label matching the website: 3h, 2d, or 31 Oct. */
export function compactTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'just now';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
}

const SECTION_LABELS: Record<string, string> = {
  update: 'Update',
  news: 'Update',
  milestones: 'Milestones',
  events: 'Events',
  awards: 'Awards',
  press: 'Press',
};

export function postSubtitle(item: FeedItem): string {
  if (item.type === 'org') return SECTION_LABELS[item.kind] ?? item.kind;
  return item.author?.headline?.trim() || SECTION_LABELS[item.kind] || item.kind;
}

async function readDetail(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail) && typeof body.detail[0] === 'string') return body.detail[0];
  } catch {
    // The body was not JSON.
  }
  return text.slice(0, 180) || `HTTP ${response.status}`;
}

function emptyCounts(): ReactionCounts {
  return { like: 0, insight: 0, congrats: 0 };
}

function asItem(raw: Partial<FeedItem> & { id: number }): FeedItem {
  const counts = raw.reaction_counts ?? emptyCounts();
  return {
    id: raw.id,
    type: raw.type === 'org' ? 'org' : 'person',
    org: raw.org
      ? { ...raw.org, logo: mediaUrl(raw.org.logo) }
      : null,
    author: raw.author
      ? { ...raw.author, profile_picture: mediaUrl(raw.author.profile_picture) }
      : null,
    kind: raw.kind ?? 'update',
    value: {
      ...raw.value,
      image: mediaUrl(raw.value?.image),
    },
    reaction_count: raw.reaction_count ?? 0,
    reaction_counts: {
      like: counts.like ?? 0,
      insight: counts.insight ?? 0,
      congrats: counts.congrats ?? 0,
    },
    comment_count: raw.comment_count ?? 0,
    viewer_reaction: raw.viewer_reaction ?? null,
    viewer_has_commented: raw.viewer_has_commented,
    is_suggested: raw.is_suggested,
    created_at: raw.created_at,
  };
}

export async function loadFeed(
  cursor?: string | null,
): Promise<{ items: FeedItem[]; nextCursor: string | null } | { detail: string }> {
  const path = cursor ? `/feed/?cursor=${encodeURIComponent(cursor)}` : '/feed/';
  let response: Response;
  try {
    response = await apiRequest(path);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] feed: request failed (${message})`);
    return { detail: message };
  }
  if (!response.ok) {
    const detail = await readDetail(response);
    console.log(`[beedero] feed: ${response.status} ${detail}`);
    return { detail };
  }
  const body = (await response.json()) as {
    items?: (Partial<FeedItem> & { id: number })[];
    next_cursor?: string | null;
  };
  const items = (body.items ?? []).map(asItem);
  console.log(`[beedero] feed: 200 count=${items.length}`);
  return { items, nextCursor: body.next_cursor ?? null };
}

/** Name and picture for the greeting and the composer. One call, no loop. */
export async function loadViewer(): Promise<Viewer> {
  const fallback: Viewer = { name: '', picture: null, postedToday: false };
  try {
    const [meResponse, postsResponse] = await Promise.all([
      apiRequest('/auth/me/'),
      apiRequest('/investors/me/posts/'),
    ]);
    let name = '';
    let picture: string | null = null;
    if (meResponse.ok) {
      const me = (await meResponse.json()) as {
        email?: string;
        investor_profile?: { full_name?: string; profile_picture?: string | null } | null;
      };
      name = me.investor_profile?.full_name?.trim() || me.email || '';
      picture = mediaUrl(me.investor_profile?.profile_picture);
    }
    let postedToday = false;
    if (postsResponse.ok) {
      const posts = (await postsResponse.json()) as { created_at?: string }[];
      const today = new Date().toISOString().slice(0, 10);
      postedToday = posts.some((post) => post.created_at?.slice(0, 10) === today);
    }
    return { name, picture, postedToday };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] feed: viewer failed (${message})`);
    return fallback;
  }
}

export async function publishUpdate(
  body: string,
): Promise<{ item: { id: number; title: string; body: string; created_at: string; occurred_at: string; author_name?: string; reaction_counts?: ReactionCounts } } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest('/investors/me/posts/', {
      method: 'POST',
      body: {
        kind: 'update',
        title: titleFromBody(body),
        body,
        occurred_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return { detail: await readDetail(response) };
  const created = (await response.json()) as {
    id: number;
    title: string;
    body: string;
    created_at: string;
    occurred_at: string;
    author_name?: string;
    reaction_counts?: ReactionCounts;
  };
  return { item: created };
}

export function createdToFeedItem(
  created: {
    id: number;
    title: string;
    body: string;
    created_at: string;
    occurred_at: string;
    author_name?: string;
    reaction_counts?: ReactionCounts;
  },
  viewer: Viewer,
): FeedItem {
  return asItem({
    id: created.id,
    type: 'person',
    author: {
      id: 0,
      name: created.author_name || viewer.name || 'You',
      profile_picture: viewer.picture,
    },
    kind: 'update',
    value: {
      title: created.title,
      body: created.body,
      occurred_at: created.occurred_at,
    },
    reaction_count: 0,
    reaction_counts: created.reaction_counts,
    comment_count: 0,
    viewer_reaction: null,
    created_at: created.created_at,
  });
}

export async function setReaction(
  activityId: number,
  kind: string | null,
): Promise<{ reaction_counts: ReactionCounts } | { detail: string }> {
  let response: Response;
  try {
    response =
      kind === null
        ? await apiRequest(`/activities/${activityId}/reactions/`, { method: 'DELETE' })
        : await apiRequest(`/activities/${activityId}/reactions/`, { method: 'POST', body: { kind } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return { detail: await readDetail(response) };
  const body = (await response.json()) as { reaction_counts?: ReactionCounts };
  return { reaction_counts: { ...emptyCounts(), ...body.reaction_counts } };
}

export async function loadComments(
  activityId: number,
): Promise<{ items: FeedComment[]; viewerHasCommented: boolean } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(`/activities/${activityId}/comments/`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return { detail: await readDetail(response) };
  const body = (await response.json()) as {
    items?: FeedComment[];
    viewer_has_commented?: boolean;
  };
  return {
    items: (body.items ?? []).map((item) => ({
      ...item,
      author_profile_picture: mediaUrl(item.author_profile_picture),
    })),
    viewerHasCommented: Boolean(body.viewer_has_commented),
  };
}

export async function postComment(
  activityId: number,
  body: string,
): Promise<FeedComment | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(`/activities/${activityId}/comments/`, { method: 'POST', body: { body } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return { detail: await readDetail(response) };
  const comment = (await response.json()) as FeedComment;
  return { ...comment, author_profile_picture: mediaUrl(comment.author_profile_picture) };
}

const previewCache = new Map<string, LinkPreview | null>();
const previewInflight = new Map<string, Promise<LinkPreview | null>>();
const PREVIEW_DELAYS_MS = [400, 800, 1500, 2500, 4000];

/** Same unfurl the website uses. Polls while the server says pending, then stops. */
export function loadLinkPreview(url: string): Promise<LinkPreview | null> {
  if (previewCache.has(url)) return Promise.resolve(previewCache.get(url) ?? null);
  const existing = previewInflight.get(url);
  if (existing) return existing;

  const job = (async (): Promise<LinkPreview | null> => {
    try {
      for (let attempt = 0; attempt <= PREVIEW_DELAYS_MS.length; attempt += 1) {
        const response = await apiRequest(`/links/preview/?url=${encodeURIComponent(url)}`);
        if (!response.ok) {
          previewCache.set(url, null);
          return null;
        }
        const data = (await response.json()) as {
          status?: string;
          url?: string;
          title?: string;
          description?: string;
          image_url?: string;
          site_name?: string;
        };
        if (data.status === 'pending') {
          const wait = PREVIEW_DELAYS_MS[attempt];
          if (wait === undefined) return null;
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }
        if (data.status !== 'ready' || !data.url) {
          previewCache.set(url, null);
          return null;
        }
        const preview: LinkPreview = {
          url: data.url,
          title: data.title ?? '',
          description: data.description ?? '',
          image_url: data.image_url ?? '',
          site_name: data.site_name ?? '',
        };
        previewCache.set(url, preview);
        return preview;
      }
      return null;
    } catch {
      return null;
    } finally {
      previewInflight.delete(url);
    }
  })();

  previewInflight.set(url, job);
  return job;
}
