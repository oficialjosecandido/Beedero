import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { restoreSession } from '@/lib/auth';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FontFamily } from '@/constants/theme';
import {
  BETA_STATUS,
  CONTACT_EMAIL,
  FOUNDER_NOTE,
  ONE_LINER,
  REGISTRY_SCOPE,
  WHAT_WORKS,
} from '@/content/landing';

const ACCESS = ['Public', 'Verified only', 'Private'] as const;

export default function LandingScreen() {
  const [access, setAccess] = useState<(typeof ACCESS)[number]>('Verified only');
  const [showLanding, setShowLanding] = useState(false);

  useEffect(() => {
    let active = true;
    restoreSession().then((signedIn) => {
      if (!active) return;
      if (signedIn) router.replace('/(app)');
      else setShowLanding(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!showLanding) return null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.wordmark}>Beedero</Text>
          <View style={styles.headerActions}>
            <Pressable onPress={() => router.push('/login')} hitSlop={8}>
              <Text style={styles.login}>Log in</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/register')} style={styles.join}>
              <Text style={styles.joinLabel}>Create account</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.headline}>{ONE_LINER}</Text>
        <View style={styles.ctaRow}>
          <Pressable onPress={() => router.push('/register')} style={styles.primary}>
            <Text style={styles.primaryLabel}>Create account</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/login')} style={styles.secondary}>
            <Text style={styles.secondaryLabel}>Log in</Text>
          </Pressable>
        </View>
        <Text style={styles.scope}>{REGISTRY_SCOPE}</Text>

        <View style={styles.band}>
          <Text style={styles.note}>{FOUNDER_NOTE.body}</Text>
          <Text style={styles.byline}>
            {FOUNDER_NOTE.name}
            <Text style={styles.bylineMuted}> · {FOUNDER_NOTE.role} · </Text>
            <Text
              style={styles.link}
              onPress={() => Linking.openURL(FOUNDER_NOTE.linkedin)}>
              LinkedIn
            </Text>
          </Text>
        </View>

        <Text style={styles.sectionTitle}>What works today</Text>
        <View style={styles.list}>
          {WHAT_WORKS.map((item) => (
            <View key={item.title} style={styles.item}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemBody}>{item.body}</Text>
            </View>
          ))}
        </View>

        <View style={styles.example}>
          <Text style={styles.exampleBadge}>Example</Text>
          <Text style={styles.exampleHint}>How one private number works on a startup’s page</Text>
          <View style={styles.pills}>
            {ACCESS.map((option) => {
              const selected = option === access;
              return (
                <Pressable
                  key={option}
                  onPress={() => setAccess(option)}
                  style={[styles.pill, selected && styles.pillOn]}>
                  <Text style={[styles.pillLabel, selected && styles.pillLabelOn]}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.figure}>
            <Text style={styles.figureLabel}>Monthly revenue</Text>
            <Text style={[styles.figureValue, access === 'Private' && styles.blurred]}>€84,600</Text>
            <Text style={styles.figureNote}>
              Visible to{' '}
              <Text style={styles.link}>
                {access === 'Public' ? 'everyone' : access === 'Private' ? 'only you' : 'approved investors'}
              </Text>
            </Text>
          </View>
          <Text style={styles.exampleFoot}>
            Tap an audience. You choose who sees each part of a page: everyone, verified investors, or
            no one.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Where we are</Text>
        <Text style={styles.body}>{BETA_STATUS}</Text>

        <Text style={styles.sectionTitle}>What it costs</Text>
        <Text style={styles.body}>
          People are free. A startup is €33 a year or €3 a month; a company €99 a year or €9 a month,
          VAT included. With the code <Text style={styles.link}>EARLYADOPTER</Text> an organisation’s
          first year is free, with no card.
        </Text>
        <Text style={styles.body}>
          Questions go to{' '}
          <Text style={styles.link} onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}>
            {CONTACT_EMAIL}
          </Text>
          .
        </Text>

        <View style={styles.ctaRow}>
          <Pressable onPress={() => router.push('/register')} style={styles.primary}>
            <Text style={styles.primaryLabel}>Create account</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/login')} style={styles.secondary}>
            <Text style={styles.secondaryLabel}>Log in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#070806',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 48,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 8,
  },
  wordmark: {
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 20,
    letterSpacing: -0.4,
    textTransform: 'uppercase',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  login: {
    color: 'rgba(255,255,255,0.6)',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  join: {
    backgroundColor: '#f9de4a',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  joinLabel: {
    color: '#050604',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  headline: {
    marginTop: 28,
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 36,
    lineHeight: 38,
    letterSpacing: -0.8,
  },
  ctaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  primary: {
    backgroundColor: '#f9de4a',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 16,
  },
  primaryLabel: {
    color: '#050604',
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  secondary: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 22,
    paddingVertical: 16,
  },
  secondaryLabel: {
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  scope: {
    color: 'rgba(255,255,255,0.5)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 22,
  },
  band: {
    marginHorizontal: -20,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 28,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.02)',
    gap: 16,
  },
  note: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: FontFamily.regular,
    fontSize: 17,
    lineHeight: 28,
  },
  byline: {
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  bylineMuted: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.medium,
  },
  link: {
    color: '#f9de4a',
    fontFamily: FontFamily.bold,
  },
  sectionTitle: {
    marginTop: 20,
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 24,
    letterSpacing: -0.4,
  },
  list: {
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  item: {
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    gap: 8,
  },
  itemTitle: {
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 18,
  },
  itemBody: {
    color: 'rgba(255,255,255,0.6)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 22,
  },
  example: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 20,
    gap: 12,
  },
  exampleBadge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.1)',
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.bold,
    fontSize: 11,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  exampleHint: {
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pillOn: {
    backgroundColor: '#f9de4a',
    borderColor: '#f9de4a',
  },
  pillLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  pillLabelOn: {
    color: '#050604',
  },
  figure: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 16,
    gap: 8,
  },
  figureLabel: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },
  figureValue: {
    color: '#ffffff',
    fontFamily: FontFamily.bold,
    fontSize: 40,
    letterSpacing: -0.8,
  },
  blurred: {
    opacity: 0.25,
  },
  figureNote: {
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 12,
  },
  exampleFoot: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 18,
  },
  body: {
    color: 'rgba(255,255,255,0.65)',
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 26,
  },
});
