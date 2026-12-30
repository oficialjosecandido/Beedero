import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily, Spacing } from '@/constants/theme';
import {
  followOrg,
  orgMeta,
  searchOrgs,
  searchPeople,
  sendConnection,
  type ConnectionStatus,
  type OrgCard,
  type PersonCard,
} from '@/lib/discover';

type Tab = 'people' | 'orgs';

const CITIES = [
  { value: '', label: 'Anywhere' },
  { value: 'lisbon', label: 'Lisbon' },
  { value: 'porto', label: 'Porto' },
  { value: 'braga', label: 'Braga' },
] as const;

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function Avatar({ name, picture, square }: { name: string; picture: string | null; square?: boolean }) {
  if (picture) {
    return <Image source={{ uri: picture }} style={square ? styles.orgLogo : styles.avatar} />;
  }
  return (
    <View style={[square ? styles.orgLogo : styles.avatar, square ? styles.orgFallback : styles.personFallback]}>
      <Text style={[styles.initials, square && styles.orgInitials]}>{initials(name)}</Text>
    </View>
  );
}

function ConnectButton({ person }: { person: PersonCard }) {
  const [status, setStatus] = useState<ConnectionStatus>(person.connection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Follow the server's status when the list reloads with a new one for this
  // person — during render, as React documents, rather than in an effect.
  const fromServer = `${person.id}:${person.connection}`;
  const [seen, setSeen] = useState(fromServer);
  if (seen !== fromServer) {
    setSeen(fromServer);
    setStatus(person.connection);
  }

  async function connect() {
    if (busy || status !== 'none') return;
    setBusy(true);
    setError(null);
    const result = await sendConnection(person.id);
    setBusy(false);
    if ('detail' in result) {
      setError(result.detail);
      return;
    }
    setStatus('pending_sent');
  }

  const label =
    status === 'pending_sent'
      ? 'Request sent'
      : status === 'pending_received'
        ? 'Request received'
        : status === 'connected'
          ? 'Connected'
          : busy
            ? 'Sending…'
            : 'Connect';

  return (
    <View style={styles.actionCol}>
      <Pressable
        onPress={connect}
        disabled={busy || status !== 'none'}
        style={[styles.connect, status !== 'none' && styles.connectDone]}>
        <Text style={[styles.connectLabel, status !== 'none' && styles.connectLabelDone]}>{label}</Text>
      </Pressable>
      {error ? <Text style={styles.actionError}>{error}</Text> : null}
    </View>
  );
}

function FollowButton({ org }: { org: OrgCard }) {
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function follow() {
    if (busy || following) return;
    setBusy(true);
    setError(null);
    const result = await followOrg(org.slug);
    setBusy(false);
    if ('detail' in result) {
      setError(result.detail);
      return;
    }
    setFollowing(true);
  }

  return (
    <View style={styles.actionCol}>
      <Pressable
        onPress={follow}
        disabled={busy || following}
        style={[styles.connect, following && styles.connectDone]}>
        <Text style={[styles.connectLabel, following && styles.connectLabelDone]}>
          {busy ? '…' : following ? 'Following' : 'Follow'}
        </Text>
      </Pressable>
      {error ? <Text style={styles.actionError}>{error}</Text> : null}
    </View>
  );
}

function PersonRow({ person }: { person: PersonCard }) {
  return (
    <View style={styles.card}>
      <Avatar name={person.name} picture={person.picture} />
      <View style={styles.cardCopy}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {person.name}
          </Text>
          {person.verified ? <Text style={styles.seal}>✓</Text> : null}
        </View>
        {person.headline ? (
          <Text style={styles.detail} numberOfLines={2}>
            {person.headline}
          </Text>
        ) : null}
        {person.city ? <Text style={styles.meta}>{person.city}</Text> : null}
      </View>
      <ConnectButton person={person} />
    </View>
  );
}

function OrgRow({ org }: { org: OrgCard }) {
  const meta = orgMeta(org);
  return (
    <View style={styles.card}>
      <Avatar name={org.name} picture={org.logo} square />
      <View style={styles.cardCopy}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {org.name}
          </Text>
          {org.verified ? <Text style={styles.seal}>✓</Text> : null}
        </View>
        {org.oneLiner ? (
          <Text style={styles.detail} numberOfLines={2}>
            {org.oneLiner}
          </Text>
        ) : null}
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {org.fundraising ? <Text style={styles.raising}>Raising</Text> : null}
        {org.openToLoan ? <Text style={styles.raising}>Open to a loan</Text> : null}
      </View>
      <FollowButton org={org} />
    </View>
  );
}

export default function DiscoverScreen() {
  const [tab, setTab] = useState<Tab>('people');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [people, setPeople] = useState<PersonCard[] | null>(null);
  const [suggestions, setSuggestions] = useState<PersonCard[]>([]);
  const [orgs, setOrgs] = useState<OrgCard[] | null>(null);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loadingMore = useRef(false);
  const requestId = useRef(0);

  useEffect(() => {
    const handle = setTimeout(() => setQuery(draft.trim()), 300);
    return () => clearTimeout(handle);
  }, [draft]);

  // What the lists on screen are an answer to. The spinner is derived from
  // comparing it with the live selection, rather than blanking the lists at
  // the top of the effect — which react-hooks/set-state-in-effect rejects.
  const key = `${tab}|${query}|${city}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const stale = loadedKey !== key;

  const applyPeople = useCallback(
    (page: Awaited<ReturnType<typeof searchPeople>>) => {
      setLoadedKey(key);
      if ('detail' in page) {
        setError(page.detail);
        setPeople([]);
        setNextOffset(null);
        return;
      }
      setError(null);
      setPeople(page.items);
      setSuggestions(page.suggestions);
      setNextOffset(page.nextOffset);
    },
    [key],
  );

  const applyOrgs = useCallback(
    (page: Awaited<ReturnType<typeof searchOrgs>>) => {
      setLoadedKey(key);
      if ('detail' in page) {
        setError(page.detail);
        setOrgs([]);
        setNextOffset(null);
        return;
      }
      setError(null);
      setOrgs(page.items);
      setNextOffset(page.nextOffset);
    },
    [key],
  );

  const load = useCallback(async () => {
    const id = ++requestId.current;
    if (tab === 'people') {
      const page = await searchPeople({ q: query, city });
      if (id === requestId.current) applyPeople(page);
      return;
    }
    const page = await searchOrgs({ q: query });
    if (id === requestId.current) applyOrgs(page);
  }, [tab, query, city, applyPeople, applyOrgs]);

  useEffect(() => {
    // The fetch is started here and the state set in the callback: the rule
    // above also rejects an effect that calls `load`, whose body sets state.
    const id = ++requestId.current;
    loadingMore.current = false;
    if (tab === 'people') {
      searchPeople({ q: query, city }).then((page) => {
        if (id === requestId.current) applyPeople(page);
      });
      return;
    }
    searchOrgs({ q: query }).then((page) => {
      if (id === requestId.current) applyOrgs(page);
    });
  }, [tab, query, city, applyPeople, applyOrgs]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function loadMorePeople() {
    // `nextOffset` still belongs to the previous search until the new one
    // lands, so paging has to wait for it.
    if (stale || nextOffset === null || loadingMore.current) return;
    loadingMore.current = true;
    const page = await searchPeople({ q: query, city, offset: nextOffset });
    loadingMore.current = false;
    if ('detail' in page) return;
    const seen = new Set((people ?? []).map((row) => row.id));
    const fresh = page.items.filter((item) => !seen.has(item.id));
    if (fresh.length === 0) {
      setNextOffset(null);
      return;
    }
    setPeople((current) => [...(current ?? []), ...fresh]);
    setNextOffset(page.nextOffset);
  }

  async function loadMoreOrgs() {
    if (stale || nextOffset === null || loadingMore.current) return;
    loadingMore.current = true;
    const page = await searchOrgs({ q: query, offset: nextOffset });
    loadingMore.current = false;
    if ('detail' in page) return;
    const seen = new Set((orgs ?? []).map((row) => row.slug));
    const fresh = page.items.filter((item) => !seen.has(item.slug));
    if (fresh.length === 0) {
      setNextOffset(null);
      return;
    }
    setOrgs((current) => [...(current ?? []), ...fresh]);
    setNextOffset(page.nextOffset);
  }

  // null is the spinner, so a list still answering an older search reads as
  // loading instead of showing the wrong rows.
  const showSuggestions = !stale && tab === 'people' && !query && suggestions.length > 0;
  // The API returns the same person in suggestions and in the directory.
  // Showing both is the duplicate: Kristijan at the top and again further down.
  const suggestedIds = new Set(showSuggestions ? suggestions.map((person) => person.id) : []);
  const list = stale
    ? null
    : tab === 'people'
      ? people === null
        ? null
        : people.filter((person) => !suggestedIds.has(person.id))
      : orgs;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={(list ?? []) as (PersonCard | OrgCard)[]}
        keyExtractor={(item) => ('slug' in item ? item.slug : String(item.id))}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Brand.yellow} />}
        onEndReached={tab === 'people' ? loadMorePeople : loadMoreOrgs}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <Image
                source={require('../../../assets/brand/icons/icon-192.png')}
                style={styles.mark}
                contentFit="cover"
              />
              <Text style={styles.wordmark}>Beedero</Text>
            </View>
            <Text style={styles.kicker}>Network directory</Text>
            <Text style={styles.title}>Discover</Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={tab === 'people' ? 'Search people' : 'Search organisations'}
              placeholderTextColor="rgba(255,255,255,0.35)"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.search}
            />
            <View style={styles.tabs}>
              <Pressable onPress={() => setTab('people')} style={[styles.tab, tab === 'people' && styles.tabOn]}>
                <Text style={[styles.tabLabel, tab === 'people' && styles.tabLabelOn]}>People</Text>
              </Pressable>
              <Pressable onPress={() => setTab('orgs')} style={[styles.tab, tab === 'orgs' && styles.tabOn]}>
                <Text style={[styles.tabLabel, tab === 'orgs' && styles.tabLabelOn]}>Organisations</Text>
              </Pressable>
            </View>
            {tab === 'people' ? (
              <View style={styles.cities}>
                {CITIES.map((option) => {
                  const on = city === option.value;
                  return (
                    <Pressable
                      key={option.label}
                      onPress={() => setCity(option.value)}
                      style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {showSuggestions ? (
              <View style={styles.suggested}>
                <Text style={styles.suggestedKicker}>Suggested for you</Text>
                <Text style={styles.suggestedTitle}>People to connect with</Text>
                {suggestions.map((person) => (
                  <PersonRow key={`suggestion-${person.id}`} person={person} />
                ))}
              </View>
            ) : null}
            {!stale && error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          list === null ? (
            <ActivityIndicator color={Brand.yellow} style={styles.spinner} />
          ) : error || showSuggestions ? (
            <View />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {query || city ? 'No matches' : tab === 'people' ? 'No one to show yet' : 'No organisations yet'}
              </Text>
              <Text style={styles.emptyBody}>
                {query || city
                  ? 'Try a wider search.'
                  : tab === 'people'
                    ? 'Check back as more founders and investors join.'
                    : 'Check back as more organisations join Beedero.'}
              </Text>
            </View>
          )
        }
        renderItem={({ item }) =>
          'slug' in item ? <OrgRow org={item} /> : <PersonRow person={item} />
        }
        ItemSeparatorComponent={() => <View style={styles.gap} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Brand.bg },
  list: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, paddingBottom: 120 },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  mark: { width: 28, height: 28, borderRadius: 8 },
  wordmark: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  kicker: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  title: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 32,
    lineHeight: 36,
    marginTop: -8,
  },
  search: {
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: 'rgba(255,255,255,0.035)',
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  tabs: { flexDirection: 'row', gap: Spacing.two },
  tab: {
    borderWidth: 1,
    borderColor: Brand.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabOn: { backgroundColor: Brand.yellow, borderColor: Brand.yellow },
  tabLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.bold, fontSize: 13 },
  tabLabelOn: { color: Brand.black },
  cities: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderColor: Brand.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { backgroundColor: Brand.yellow, borderColor: Brand.yellow },
  chipLabel: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.bold, fontSize: 12 },
  chipLabelOn: { color: Brand.black },
  suggested: { gap: Spacing.two },
  suggestedKicker: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  suggestedTitle: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 18, marginBottom: Spacing.one },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: 'rgba(255,255,255,0.025)',
    padding: Spacing.three,
  },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  orgLogo: { width: 44, height: 44, borderRadius: 8 },
  personFallback: { backgroundColor: '#5f6b80', alignItems: 'center', justifyContent: 'center' },
  orgFallback: { backgroundColor: '#2a2f3a', alignItems: 'center', justifyContent: 'center' },
  initials: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 14 },
  orgInitials: { fontSize: 18 },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, color: Brand.white, fontFamily: FontFamily.bold, fontSize: 15 },
  seal: { color: Brand.yellow, fontFamily: FontFamily.bold, fontSize: 12 },
  detail: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.regular, fontSize: 13, lineHeight: 18 },
  meta: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 12 },
  raising: { color: Brand.yellow, fontFamily: FontFamily.bold, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
  actionCol: { alignItems: 'flex-end', gap: 4, maxWidth: 110 },
  connect: { backgroundColor: Brand.yellow, paddingHorizontal: 10, paddingVertical: 8 },
  connectDone: { backgroundColor: 'transparent', borderWidth: 1, borderColor: Brand.border },
  connectLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 12 },
  connectLabelDone: { color: 'rgba(255,255,255,0.55)' },
  actionError: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 11, textAlign: 'right' },
  gap: { height: Spacing.two },
  empty: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 16,
    backgroundColor: Brand.surface,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  emptyTitle: { color: Brand.white, fontFamily: FontFamily.semibold, fontSize: 16 },
  emptyBody: { color: 'rgba(255,255,255,0.72)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 21 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 13 },
  spinner: { marginTop: Spacing.four },
});
