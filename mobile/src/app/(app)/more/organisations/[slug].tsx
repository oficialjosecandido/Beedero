import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import { loadWorkspace, publishUpdate, type OrgWorkspace } from '@/lib/orgs';

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function day(value: string | null): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export default function OrganisationScreen() {
  const params = useLocalSearchParams<{ slug: string; name?: string; role?: string }>();
  const slug = one(params.slug);
  const name = one(params.name) || slug;
  const role = one(params.role);
  const [org, setOrg] = useState<OrgWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);

  function reload() {
    loadWorkspace(slug, name, role).then((result) => {
      if ('detail' in result) {
        setError(result.detail);
        setOrg(null);
        return;
      }
      setError(null);
      setOrg(result);
    });
  }

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    loadWorkspace(slug, name, role).then((result) => {
      if (cancelled) return;
      if ('detail' in result) {
        setError(result.detail);
        setOrg(null);
        return;
      }
      setError(null);
      setOrg(result);
    });
    return () => {
      cancelled = true;
    };
  }, [slug, name, role]);

  async function publish() {
    const body = draft.trim();
    if (!body || !org) return;
    setPosting(true);
    const result = await publishUpdate(org.slug, body);
    setPosting(false);
    if ('detail' in result) {
      setError(result.detail);
      return;
    }
    setDraft('');
    reload();
  }

  return (
    <Detail title={name}>
      <ScrollView contentContainerStyle={styles.list}>
        {!org && !error ? <ActivityIndicator color={Brand.yellow} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {org ? (
          <>
            <Text style={styles.meta}>
              {org.role || role}
              {org.plan ? ` · ${org.plan}` : ''}
              {org.until ? ` until ${day(org.until)}` : ''}
            </Text>
            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{org.followers}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{org.views}</Text>
                <Text style={styles.statLabel}>Views, 30 days</Text>
              </View>
            </View>

            <Text style={styles.section}>Team</Text>
            {org.members.map((member) => (
              <View key={member.id} style={styles.card}>
                <Text style={styles.cardTitle}>{member.name}</Text>
                <Text style={styles.meta}>
                  {[member.title, member.role].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ))}

            <Text style={styles.section}>Updates</Text>
            {org.canPost ? (
              <View style={styles.card}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="An update for people who follow you"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  multiline
                  style={styles.input}
                />
                <Pressable onPress={publish} disabled={posting || !draft.trim()} style={styles.button}>
                  <Text style={styles.buttonLabel}>{posting ? '…' : 'Publish'}</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.meta}>Posting is closed until the next slot, or until the plan is active.</Text>
            )}
            {org.posts.length === 0 ? <Text style={styles.meta}>No updates yet.</Text> : null}
            {org.posts.map((post) => (
              <View key={post.id} style={styles.card}>
                <Text style={styles.cardTitle}>{post.title}</Text>
                {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
              </View>
            ))}

            {org.jobs.length > 0 ? <Text style={styles.section}>Roles</Text> : null}
            {org.jobs.map((job) => (
              <View key={job.id} style={styles.card}>
                <Text style={styles.cardTitle}>{job.title}</Text>
                <Text style={styles.meta}>{job.status}</Text>
              </View>
            ))}
            <Text style={styles.note}>
              Editing the public profile, billing and the data room stays on the website.
            </Text>
          </>
        ) : null}
      </ScrollView>
    </Detail>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.two },
  meta: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 18 },
  stats: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: 4 },
  statValue: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 22 },
  statLabel: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 12 },
  section: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: Spacing.three,
  },
  card: { borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: 6 },
  cardTitle: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 15 },
  body: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  input: {
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 15,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  button: { alignSelf: 'flex-start', backgroundColor: Brand.yellow, paddingHorizontal: 14, paddingVertical: 8 },
  buttonLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 13 },
  note: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 18, marginTop: Spacing.three },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
