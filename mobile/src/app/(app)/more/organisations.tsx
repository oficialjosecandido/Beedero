import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { Detail } from '@/components/detail';
import { Brand, FontFamily, Spacing } from '@/constants/theme';
import { loadMyOrgs, type MyOrg } from '@/lib/orgs';

export default function OrganisationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<MyOrg[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMyOrgs().then((result) => {
      if ('detail' in result) {
        setError(result.detail);
        setItems([]);
        return;
      }
      setItems(result.items);
    });
  }, []);

  return (
    <Detail title="Organisations">
      <ScrollView contentContainerStyle={styles.list}>
        {!items ? <ActivityIndicator color={Brand.yellow} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items?.length === 0 && !error ? (
          <Text style={styles.empty}>You are not on a team yet. Creating one is still on the website.</Text>
        ) : null}
        {items?.map((org) => (
          <Pressable
            key={org.slug}
            onPress={() =>
              router.push({
                pathname: '/more/organisations/[slug]',
                params: { slug: org.slug, name: org.name, role: org.role },
              })
            }
            style={styles.card}>
            <Text style={styles.name}>{org.name}</Text>
            <Text style={styles.meta}>
              {org.role}
              {org.status ? ` · ${org.status}` : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </Detail>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.four, paddingBottom: 120, gap: Spacing.two },
  card: { borderWidth: 1, borderColor: Brand.border, padding: Spacing.three, gap: 4 },
  name: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  meta: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 13 },
  empty: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 14 },
});
