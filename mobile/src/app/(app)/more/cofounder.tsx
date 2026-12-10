import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import { loadCofounder, sendInterest, type Builder, type CofounderMatch } from '@/lib/more';

type Tab = 'deck' | 'interested' | 'matches';

export default function CofounderScreen() {
  const [tab, setTab] = useState<Tab>('deck');
  const [active, setActive] = useState(false);
  const [deck, setDeck] = useState<Builder[] | null>(null);
  const [candidates, setCandidates] = useState<Builder[]>([]);
  const [matches, setMatches] = useState<CofounderMatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function apply(result: Awaited<ReturnType<typeof loadCofounder>>) {
    if ('detail' in result) {
      setError(result.detail);
      setDeck([]);
      return;
    }
    setError(null);
    setActive(result.active);
    setDeck(result.deck);
    setCandidates(result.candidates);
    setMatches(result.matches);
  }

  function reload() {
    setDeck(null);
    loadCofounder().then(apply);
  }

  useEffect(() => {
    // Loads directly instead of calling `reload`: that one blanks the deck
    // first, and a synchronous setState in an effect body is what
    // react-hooks/set-state-in-effect rejects. On mount the deck is already
    // null, which is the spinner.
    let live = true;
    loadCofounder().then((result) => {
      if (live) apply(result);
    });
    return () => {
      live = false;
    };
  }, []);

  async function choose(card: Builder, liked: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await sendInterest(card.id, liked);
    setBusy(false);
    if ('detail' in result) {
      setError(result.detail);
      return;
    }
    setDeck((current) => (current ?? []).filter((item) => item.id !== card.id));
    if (liked) reload();
  }

  const card = deck?.[0];

  return (
    <Detail title="Find a co-founder">
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.tabs}>
          {(
            [
              ['deck', 'Discover'],
              ['interested', 'Interested'],
              ['matches', 'Matches'],
            ] as const
          ).map(([value, label]) => (
            <Pressable key={value} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.tabOn]}>
              <Text style={[styles.tabLabel, tab === value && styles.tabLabelOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {!active && tab === 'deck' ? (
          <Text style={styles.hint}>You can look through people now. Saying you are interested needs your own opportunity on the website.</Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {deck === null ? <ActivityIndicator color={Brand.yellow} /> : null}

        {tab === 'deck' && deck ? (
          card ? (
            <View style={styles.card}>
              <Face name={card.name} picture={card.picture} />
              <Text style={styles.name}>{card.name}</Text>
              {card.headline ? <Text style={styles.headline}>{card.headline}</Text> : null}
              {card.commitment ? <Text style={styles.meta}>{card.commitment}</Text> : null}
              {card.lookingFor ? <Text style={styles.body}>Looking for {card.lookingFor}</Text> : null}
              {card.pitch ? <Text style={styles.body}>{card.pitch}</Text> : null}
              <View style={styles.actions}>
                <Pressable onPress={() => choose(card, false)} disabled={busy} style={styles.pass}>
                  <Text style={styles.passLabel}>{busy ? '…' : 'Pass'}</Text>
                </Pressable>
                <Pressable onPress={() => choose(card, true)} disabled={busy} style={styles.like}>
                  <Text style={styles.likeLabel}>{busy ? '…' : 'Interested'}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Text style={styles.hint}>No more people in today&apos;s deck.</Text>
          )
        ) : null}

        {tab === 'interested'
          ? candidates.map((person) => (
              <View key={person.id} style={styles.line}>
                <Face name={person.name} picture={person.picture} />
                <View style={styles.copy}>
                  <Text style={styles.name}>{person.name}</Text>
                  {person.headline ? <Text style={styles.headline}>{person.headline}</Text> : null}
                </View>
              </View>
            ))
          : null}
        {tab === 'interested' && candidates.length === 0 && deck ? (
          <Text style={styles.hint}>Nobody has said they are interested yet.</Text>
        ) : null}

        {tab === 'matches'
          ? matches.map((match) => (
              <View key={match.id} style={styles.line}>
                <Face name={match.name} picture={match.picture} />
                <View style={styles.copy}>
                  <Text style={styles.name}>{match.name}</Text>
                  <Text style={styles.meta}>{match.outcome}</Text>
                </View>
              </View>
            ))
          : null}
        {tab === 'matches' && matches.length === 0 && deck ? (
          <Text style={styles.hint}>Matches appear when interest is mutual.</Text>
        ) : null}
      </ScrollView>
    </Detail>
  );
}

function Face({ name, picture }: { name: string; picture: string | null }) {
  if (picture) return <Image source={{ uri: picture }} style={styles.avatar} />;
  return (
    <View style={styles.avatar}>
      <Text style={styles.initial}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.three },
  tabs: { flexDirection: 'row', gap: Spacing.two },
  tab: { borderWidth: 1, borderColor: Brand.border, paddingHorizontal: 12, paddingVertical: 8 },
  tabOn: { backgroundColor: Brand.yellow, borderColor: Brand.yellow },
  tabLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.bold, fontSize: 13 },
  tabLabelOn: { color: Brand.black },
  hint: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  card: { borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: Spacing.two },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 6 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#5f6b80',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 18 },
  copy: { flex: 1, gap: 2 },
  name: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 18 },
  headline: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.regular, fontSize: 14 },
  meta: { color: Brand.yellow, fontFamily: FontFamily.medium, fontSize: 13 },
  body: { color: 'rgba(255,255,255,0.8)', fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.two },
  pass: { flex: 1, borderWidth: 1, borderColor: Brand.border, alignItems: 'center', paddingVertical: 12 },
  passLabel: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 14 },
  like: { flex: 1, backgroundColor: Brand.yellow, alignItems: 'center', paddingVertical: 12 },
  likeLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 14 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
