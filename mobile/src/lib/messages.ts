import { apiRequest } from '@/lib/auth';

export type Conversation = {
  id: number;
  name: string;
  picture: string | null;
  preview: string;
  unread: number;
};

export type ChatMessage = {
  id: number;
  body: string;
  mine: boolean;
};

export type Inbox =
  | { ok: true; items: Conversation[] }
  | { ok: false; detail: string };

function pictureUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const api = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
  const origin = api.replace(/\/api$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

async function readDetail(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as { detail?: string };
    if (typeof body.detail === 'string') return body.detail;
  } catch {
    // The body was not JSON.
  }
  return text.slice(0, 180) || `HTTP ${response.status}`;
}

/** GET /conversations/. Logs one line to Metro. */
export async function loadConversations(): Promise<Inbox> {
  let response: Response;
  try {
    response = await apiRequest('/conversations/');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    console.log(`[beedero] messages: request failed (${message})`);
    return { ok: false, detail: message };
  }
  if (!response.ok) {
    const detail = await readDetail(response);
    console.log(`[beedero] messages: ${response.status} ${detail}`);
    return { ok: false, detail };
  }
  const body = (await response.json()) as {
    items?: {
      id: number;
      other_participant?: { name?: string; profile_picture?: string | null };
      last_message?: { body?: string } | null;
      unread_count?: number;
    }[];
  };
  const items: Conversation[] = (body.items ?? []).map((item) => ({
    id: item.id,
    name: item.other_participant?.name?.trim() || 'Someone',
    picture: pictureUrl(item.other_participant?.profile_picture),
    preview: item.last_message?.body?.trim() || '',
    unread: item.unread_count ?? 0,
  }));
  console.log(`[beedero] messages: ${response.status} count=${items.length}`);
  return { ok: true, items };
}

/** GET /conversations/<id>/messages/. Newest first from the API, returned oldest first.
 * `after` asks only for messages the device does not have yet. */
export async function loadThread(
  id: number,
  options: { quiet?: boolean; after?: number } = {},
): Promise<ChatMessage[] | { detail: string }> {
  const search = options.after ? `?after=${options.after}` : '';
  let response: Response;
  try {
    response = await apiRequest(`/conversations/${id}/messages/${search}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    if (!options.quiet) console.log(`[beedero] messages: thread failed (${message})`);
    return { detail: message };
  }
  if (!response.ok) {
    const detail = await readDetail(response);
    if (!options.quiet) console.log(`[beedero] messages: thread ${response.status} ${detail}`);
    return { detail };
  }
  const body = (await response.json()) as {
    items?: { id: number; body: string; is_mine: boolean }[];
  };
  const items = (body.items ?? []).map((item) => ({
    id: item.id,
    body: item.body,
    mine: item.is_mine,
  }));
  if (!options.quiet) console.log(`[beedero] messages: thread ${id} count=${items.length}`);
  return items.reverse();
}

export async function sendThreadMessage(
  id: number,
  body: string,
): Promise<ChatMessage | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(`/conversations/${id}/messages/`, { method: 'POST', body: { body } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'network';
    return { detail: message };
  }
  if (!response.ok) return { detail: await readDetail(response) };
  const message = (await response.json()) as { id: number; body: string; is_mine: boolean };
  return { id: message.id, body: message.body, mine: message.is_mine };
}
