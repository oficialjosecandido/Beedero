import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily, Spacing } from '@/constants/theme';

const ITEMS = [
  {
    href: '/more/organisations',
    title: 'Organisations',
    body: 'The ones you belong to: plan, team, updates and roles.',
    icon: 'business-outline',
  },
  {
    href: '/more/network',
    title: 'My network',
    body: "People you're connected to, and requests waiting on you.",
    icon: 'people-outline',
  },
  {
    href: '/more/opportunities',
    title: 'Opportunities',
    body: 'Roles at startups and companies, co-founder roles included.',
    icon: 'briefcase-outline',
  },
  {
    href: '/more/cofounder',
    title: 'Find a co-founder',
    body: "Discover opportunities, publish yours, and see who said they're interested.",
    icon: 'git-network-outline',
  },
  {
    href: '/more/notifications',
    title: 'Notifications',
    body: 'Matches, connection requests, and organisation confirmations.',
    icon: 'notifications-outline',
  },
] as const;

export default function MoreScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>More</Text>
        <Text style={styles.title}>The rest of Beedero.</Text>
        <Text style={styles.subtitle}>Same places as the web app.</Text>
        {ITEMS.map((item) => (
          <Pressable key={item.href} onPress={() => router.push(item.href)} style={styles.card}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardBody}>{item.body}</Text>
            </View>
            <Ionicons name={item.icon} size={18} color={Brand.yellow} />
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Brand.bg },
  content: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, paddingBottom: 120, gap: Spacing.three },
  kicker: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  title: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 32, lineHeight: 36, marginTop: -8 },
  subtitle: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 15, marginTop: -8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 16,
    backgroundColor: Brand.surface,
    padding: Spacing.three,
  },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { color: Brand.white, fontFamily: FontFamily.semibold, fontSize: 16 },
  cardBody: { color: 'rgba(255,255,255,0.72)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
});
