import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily, Spacing } from '@/constants/theme';

export function Screen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/brand/icons/icon-192.png')}
            style={styles.mark}
            contentFit="cover"
          />
          <Text style={styles.wordmark}>Beedero</Text>
        </View>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Brand.bg,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: 120,
    gap: Spacing.three,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  wordmark: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  title: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 32,
    lineHeight: 36,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.72)',
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 24,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: Brand.surface,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardTitle: {
    color: Brand.white,
    fontFamily: FontFamily.semibold,
    fontSize: 16,
  },
  cardBody: {
    color: 'rgba(255,255,255,0.72)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 21,
  },
});
