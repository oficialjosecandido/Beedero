import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import { applyToJob, loadJobs, type Job } from '@/lib/more';

export default function OpportunitiesScreen() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  // The results carry the search they answered, so "loading" is derived from
  // comparing it with the live query instead of being set at the top of the
  // effect — which react-hooks/set-state-in-effect rejects. A reply for an
  // old search can't paint over a newer one either.
  const [loaded, setLoaded] = useState<{ query: string; jobs: Job[]; error: string | null } | null>(
    null,
  );
  const current = loaded?.query === query ? loaded : null;
  const jobs = current?.jobs ?? null;
  const error = current?.error ?? null;
  const [open, setOpen] = useState<Job | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    const handle = setTimeout(() => setQuery(draft.trim()), 300);
    return () => clearTimeout(handle);
  }, [draft]);

  useEffect(() => {
    let live = true;
    loadJobs(query).then((result) => {
      if (!live) return;
      setLoaded(
        'detail' in result
          ? { query, jobs: [], error: result.detail }
          : { query, jobs: result.items, error: null },
      );
    });
    return () => {
      live = false;
    };
  }, [query]);

  async function apply() {
    if (!open || sending) return;
    setSending(true);
    setApplyError(null);
    const result = await applyToJob(open.id, note.trim());
    setSending(false);
    if ('detail' in result) {
      setApplyError(result.detail);
      return;
    }
    setSent(true);
  }

  if (open) {
    return (
      <Detail title={open.title}>
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={styles.org}>{open.orgName}{open.orgVerified ? ' · Verified' : ''}</Text>
          {open.location ? <Text style={styles.meta}>{open.location}</Text> : null}
          {open.engagement ? <Text style={styles.meta}>{open.engagement}</Text> : null}
          {open.description ? <Text style={styles.body}>{open.description}</Text> : null}
          {sent ? (
            <Text style={styles.sent}>Application sent.</Text>
          ) : (
            <>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="A short note for the team"
                placeholderTextColor="rgba(255,255,255,0.35)"
                multiline
                style={styles.note}
              />
              {applyError ? <Text style={styles.error}>{applyError}</Text> : null}
              <Pressable onPress={apply} disabled={sending} style={styles.apply}>
                <Text style={styles.applyLabel}>{sending ? 'Sending…' : 'Apply'}</Text>
              </Pressable>
            </>
          )}
          <Pressable onPress={() => { setOpen(null); setSent(false); setNote(''); setApplyError(null); }}>
            <Text style={styles.back}>All roles</Text>
          </Pressable>
        </ScrollView>
      </Detail>
    );
  }

  return (
    <Detail title="Opportunities">
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Search roles"
          placeholderTextColor="rgba(255,255,255,0.35)"
          autoCapitalize="none"
          style={styles.search}
        />
        {!jobs ? <ActivityIndicator color={Brand.yellow} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {jobs?.length === 0 && !error ? <Text style={styles.meta}>No roles match this search.</Text> : null}
        {jobs?.map((job) => (
          <Pressable key={job.id} onPress={() => setOpen(job)} style={styles.card}>
            <Text style={styles.jobTitle}>{job.title}</Text>
            <Text style={styles.org}>{job.orgName}</Text>
            {job.location || job.engagement ? (
              <Text style={styles.meta}>{[job.engagement, job.location].filter(Boolean).join(' · ')}</Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </Detail>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.three },
  search: {
    borderWidth: 1,
    borderColor: Brand.border,
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  card: { borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: 4 },
  jobTitle: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  org: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 14 },
  meta: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 13 },
  body: { color: 'rgba(255,255,255,0.8)', fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 22 },
  note: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: Brand.border,
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    padding: 12,
    textAlignVertical: 'top',
  },
  apply: { alignSelf: 'flex-start', backgroundColor: Brand.yellow, paddingHorizontal: 16, paddingVertical: 12 },
  applyLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 14 },
  sent: { color: Brand.yellow, fontFamily: FontFamily.bold, fontSize: 15 },
  back: { color: Brand.yellow, fontFamily: FontFamily.bold, fontSize: 14 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
