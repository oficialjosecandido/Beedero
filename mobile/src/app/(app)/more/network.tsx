import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import {
  acceptRequest,
  declineRequest,
  loadNetwork,
  withdrawRequest,
  type Connection,
  type ConnectionRequest,
  type FollowedOrg,
} from '@/lib/more';

function initials(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function Face({ name, picture }: { name: string; picture: string | null }) {
  if (picture) return <Image source={{ uri: picture }} style={styles.avatar} />;
  return (
    <View style={styles.avatar}>
      <Text style={styles.initials}>{initials(name)}</Text>
    </View>
  );
}

export default function NetworkScreen() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadNetwork>> | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function reload() {
    setData(null);
    loadNetwork().then(setData);
  }

  useEffect(() => {
    // Loads directly instead of calling `reload`: that one blanks the list
    // first, and a synchronous setState in an effect body is what
    // react-hooks/set-state-in-effect rejects. On mount there is nothing to
    // blank anyway — `data` starts null, which is the spinner.
    let live = true;
    loadNetwork().then((result) => {
      if (live) setData(result);
    });
    return () => {
      live = false;
    };
  }, []);

  async function run(id: number, action: (id: number) => Promise<{ ok: true } | { detail: string }>) {
    setBusy(id);
    setActionError(null);
    const result = await action(id);
    setBusy(null);
    if ('detail' in result) {
      setActionError(result.detail);
      return;
    }
    reload();
  }

  return (
    <Detail title="My network">
      <ScrollView contentContainerStyle={styles.list}>
        {!data ? <ActivityIndicator color={Brand.yellow} /> : null}
        {data && 'detail' in data ? <Text style={styles.error}>{data.detail}</Text> : null}
        {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        {data && !('detail' in data) ? (
          <>
            <Section title="Requests">
              {data.requests.length === 0 ? <Empty text="No requests waiting on you." /> : null}
              {data.requests.map((item) => (
                <RequestRow
                  key={item.id}
                  item={item}
                  busy={busy === item.id}
                  onAccept={() => run(item.id, acceptRequest)}
                  onDecline={() => run(item.id, declineRequest)}
                />
              ))}
            </Section>
            <Section title="Sent">
              {data.sent.length === 0 ? <Empty text="You have no outstanding requests." /> : null}
              {data.sent.map((item) => (
                <Row key={item.id} name={item.person.name} picture={item.person.picture} detail={item.person.headline}>
                  <Pressable onPress={() => run(item.id, withdrawRequest)} style={styles.ghost}>
                    <Text style={styles.ghostLabel}>{busy === item.id ? '…' : 'Withdraw'}</Text>
                  </Pressable>
                </Row>
              ))}
            </Section>
            <Section title="Connections">
              {data.connections.length === 0 ? <Empty text="Connect with people from Discover." /> : null}
              {data.connections.map((item) => (
                <PersonLine key={item.id} item={item} />
              ))}
            </Section>
            <Section title="Following">
              {data.following.length === 0 ? <Empty text="Organisations you follow show up here." /> : null}
              {data.following.map((org) => (
                <OrgLine key={org.slug} org={org} />
              ))}
            </Section>
          </>
        ) : null}
      </ScrollView>
    </Detail>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

function RequestRow({
  item,
  busy,
  onAccept,
  onDecline,
}: {
  item: ConnectionRequest;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <Row name={item.person.name} picture={item.person.picture} detail={item.note || item.person.headline}>
      <View style={styles.actions}>
        <Pressable onPress={onDecline} style={styles.ghost}>
          <Text style={styles.ghostLabel}>{busy ? '…' : 'Decline'}</Text>
        </Pressable>
        <Pressable onPress={onAccept} style={styles.yellow}>
          <Text style={styles.yellowLabel}>{busy ? '…' : 'Accept'}</Text>
        </Pressable>
      </View>
    </Row>
  );
}

function PersonLine({ item }: { item: Connection }) {
  return <Row name={item.person.name} picture={item.person.picture} detail={item.person.headline} />;
}

function OrgLine({ org }: { org: FollowedOrg }) {
  return <Row name={org.name} picture={org.logo} detail="Organisation" />;
}

function Row({
  name,
  picture,
  detail,
  children,
}: {
  name: string;
  picture: string | null;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Face name={name} picture={picture} />
      <View style={styles.copy}>
        <Text style={styles.name}>{name}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.four },
  section: { gap: Spacing.two },
  sectionTitle: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  empty: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 8 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#5f6b80',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 14 },
  copy: { flex: 1, gap: 2 },
  name: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 15 },
  detail: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 6 },
  ghost: { borderWidth: 1, borderColor: Brand.border, paddingHorizontal: 10, paddingVertical: 8 },
  ghostLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.bold, fontSize: 12 },
  yellow: { backgroundColor: Brand.yellow, paddingHorizontal: 10, paddingVertical: 8 },
  yellowLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 12 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
