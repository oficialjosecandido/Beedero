import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import { loadNotices, markNoticesRead, type Notice } from '@/lib/more';
import { disablePush, enablePush, pushPreference } from '@/lib/push';

export default function NotificationsScreen() {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  function reload() {
    loadNotices().then((result) => {
      if ('detail' in result) {
        setError(result.detail);
        setItems([]);
        return;
      }
      setError(null);
      setItems(result.items);
    });
  }

  useEffect(() => {
    reload();
    pushPreference()
      .then(setPush)
      .catch(() => setPush(false));
  }, []);

  async function togglePush(value: boolean) {
    setPushBusy(true);
    setError(null);
    const problem = value ? await enablePush() : await disablePush();
    setPushBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    setPush(value);
  }

  async function open(item: Notice) {
    if (item.read) return;
    setItems((current) => current?.map((row) => (row.id === item.id ? { ...row, read: true } : row)) ?? null);
    await markNoticesRead([item.id]);
  }

  async function markAll() {
    const result = await markNoticesRead();
    if ('ok' in result) reload();
    else setError(result.detail);
  }

  const unread = items?.some((item) => !item.read) ?? false;

  return (
    <Detail title="Notifications">
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.pushRow}>
          <View style={styles.pushText}>
            <Text style={styles.title}>Push on this phone</Text>
            <Text style={styles.body}>Matches, requests and messages, same as the website.</Text>
          </View>
          <Switch
            value={push}
            disabled={pushBusy}
            onValueChange={togglePush}
            trackColor={{ false: 'rgba(255,255,255,0.2)', true: Brand.yellow }}
            thumbColor={Brand.white}
          />
        </View>
        {unread ? (
          <Pressable onPress={markAll} style={styles.mark}>
            <Text style={styles.markLabel}>Mark all read</Text>
          </Pressable>
        ) : null}
        {!items ? <ActivityIndicator color={Brand.yellow} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items?.length === 0 && !error ? <Text style={styles.empty}>Nothing new.</Text> : null}
        {items?.map((item) => (
          <Pressable key={item.id} onPress={() => open(item)} style={[styles.card, !item.read && styles.unread]}>
            <View style={styles.row}>
              {!item.read ? <View style={styles.dot} /> : null}
              <Text style={styles.title}>{item.title}</Text>
            </View>
            {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </Detail>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.two },
  pushRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: Brand.border,
    padding: Spacing.three,
    marginBottom: Spacing.two,
  },
  pushText: { flex: 1, gap: 4 },
  mark: { alignSelf: 'flex-start', marginBottom: Spacing.two },
  markLabel: { color: Brand.yellow, fontFamily: FontFamily.bold, fontSize: 13 },
  card: { borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: 6 },
  unread: { borderColor: 'rgba(249,222,74,0.45)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.yellow },
  title: { flex: 1, color: Brand.white, fontFamily: FontFamily.bold, fontSize: 15 },
  body: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  empty: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 14 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
