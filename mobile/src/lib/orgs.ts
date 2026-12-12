import { apiRequest } from '@/lib/auth';

export type MyOrg = {
  slug: string;
  name: string;
  role: string;
  status: string;
};

export type OrgWorkspace = {
  slug: string;
  name: string;
  role: string;
  status: string;
  plan: string;
  until: string | null;
  followers: number;
  views: number;
  canPost: boolean;
  members: { id: number; name: string; role: string; title: string }[];
  posts: { id: number; title: string; body: string }[];
  jobs: { id: number; title: string; status: string }[];
};

async function read(path: string): Promise<Response | { detail: string }> {
  try {
    return await apiRequest(path);
  } catch (err) {
    return { detail: err instanceof Error ? err.message : 'network' };
  }
}

function planLabel(state: string | undefined): string {
  const labels: Record<string, string> = {
    free_year: 'Free year',
    trialing: 'Card on file',
    active: 'Paid',
    past_due: 'Payment failed',
    comp: 'Complimentary',
    needs_plan: 'No plan',
    lapsed: 'Paused',
  };
  return labels[state ?? ''] ?? 'Plan';
}

export async function loadMyOrgs(): Promise<{ items: MyOrg[] } | { detail: string }> {
  const response = await read('/auth/me/');
  if ('detail' in response) return response;
  if (!response.ok) return { detail: 'Could not load your organisations.' };
  const body = (await response.json()) as {
    memberships?: { org?: string; org_name?: string; role_label?: string; org_status?: string; ended_on?: string | null }[];
  };
  return {
    items: (body.memberships ?? [])
      .filter((item) => item.org && !item.ended_on)
      .map((item) => ({
        slug: item.org ?? '',
        name: item.org_name?.trim() || 'Organisation',
        role: item.role_label?.trim() || 'Member',
        status: (item.org_status ?? '').replace(/_/g, ' '),
      })),
  };
}

export async function loadWorkspace(
  slug: string,
  name: string,
  role: string,
): Promise<OrgWorkspace | { detail: string }> {
  const [billing, stats, members, feed, posting, jobs] = await Promise.all([
    read(`/orgs/${slug}/billing/`),
    read(`/orgs/${slug}/stats/?range=30d`),
    read(`/orgs/${slug}/members/`),
    read(`/orgs/${slug}/feed/`),
    read(`/orgs/${slug}/posting-status/`),
    read(`/orgs/${slug}/jobs/`),
  ]);
  for (const response of [billing, stats, members, feed, posting]) {
    if ('detail' in response) return response;
    if (!response.ok) return { detail: 'Could not open this organisation.' };
  }
  const plan = (await (billing as Response).json()) as { state?: string; until?: string | null };
  const numbers = (await (stats as Response).json()) as { followers_count?: number; profile_views?: number };
  const team = (await (members as Response).json()) as { id: number; full_name?: string; role?: string; title?: string }[];
  const updates = (await (feed as Response).json()) as {
    items?: { id: number; value?: { title?: string; body?: string } }[];
  };
  const gate = (await (posting as Response).json()) as { can_post?: boolean };
  let openJobs: { id: number; title: string; status: string }[] = [];
  if (jobs instanceof Response && jobs.ok) {
    const body = (await jobs.json()) as { items?: { id: number; title?: string; status?: string }[] };
    openJobs = (body.items ?? []).map((job) => ({
      id: job.id,
      title: job.title?.trim() || 'Role',
      status: (job.status ?? '').replace(/_/g, ' '),
    }));
  }
  return {
    slug,
    name,
    role,
    status: '',
    plan: planLabel(plan.state),
    until: plan.until ?? null,
    followers: numbers.followers_count ?? 0,
    views: numbers.profile_views ?? 0,
    canPost: Boolean(gate.can_post),
    members: (Array.isArray(team) ? team : []).map((member) => ({
      id: member.id,
      name: member.full_name?.trim() || 'Member',
      role: (member.role ?? '').replace(/_/g, ' '),
      title: member.title?.trim() ?? '',
    })),
    posts: (updates.items ?? []).slice(0, 8).map((item) => ({
      id: item.id,
      title: item.value?.title?.trim() || 'Update',
      body: item.value?.body?.trim() ?? '',
    })),
    jobs: openJobs,
  };
}

export async function publishUpdate(slug: string, body: string): Promise<{ ok: true } | { detail: string }> {
  let response: Response;
  try {
    response = await apiRequest(`/orgs/${slug}/feed/`, {
      method: 'POST',
      body: { kind: 'update', body },
    });
  } catch (err) {
    return { detail: err instanceof Error ? err.message : 'network' };
  }
  if (response.ok) return { ok: true };
  const text = await response.text();
  try {
    const parsed = JSON.parse(text) as { detail?: string; kind?: string };
    return { detail: parsed.detail || parsed.kind || 'Could not publish that.' };
  } catch {
    return { detail: 'Could not publish that.' };
  }
}
