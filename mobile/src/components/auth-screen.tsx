import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FontFamily } from '@/constants/theme';
import { authErrorMessage, looksLikeEmail, sendSignInCode, verifySignInCode } from '@/lib/auth';

export function AuthScreen({
  title,
  subtitle,
  submitLabel,
  alternateLabel,
  alternateHref,
  footnote,
}: {
  title: string;
  subtitle?: string;
  submitLabel: string;
  alternateLabel: string;
  alternateHref: '/login' | '/register';
  footnote: string;
}) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function send() {
    const address = email.trim().toLowerCase();
    if (!looksLikeEmail(address)) {
      setError('Enter a valid email address.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await sendSignInCode(address);
      setSentTo(address);
    } catch (err) {
      setError(authErrorMessage(err instanceof Error ? err.message : 'network'));
    } finally {
      setPending(false);
    }
  }

  async function confirm() {
    if (!sentTo) return;
    setPending(true);
    setError(null);
    try {
      await verifySignInCode(sentTo, code);
      router.replace('/(app)');
    } catch (err) {
      setError(authErrorMessage(err instanceof Error ? err.message : 'network'));
    } finally {
      setPending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.card}>
          <Pressable onPress={() => (sentTo ? setSentTo(null) : router.back())} hitSlop={8}>
            <Text style={styles.back}>{sentTo ? 'Use a different email' : 'Back'}</Text>
          </Pressable>
          <Text style={styles.badge}>Beedero</Text>
          <Text style={styles.title}>{sentTo ? 'Check your inbox' : title}</Text>
          {sentTo ? (
            <Text style={styles.subtitle}>
              We sent a 6-digit code to {sentTo}. Enter it below — it expires in 10 minutes.
            </Text>
          ) : (
            subtitle && <Text style={styles.subtitle}>{subtitle}</Text>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {sentTo ? (
            <>
              <Text style={styles.label}>Sign-in code</Text>
              <TextInput
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={7}
                placeholder="123456"
                placeholderTextColor="#71717a"
                style={[styles.input, styles.code]}
              />
              <Pressable onPress={confirm} disabled={pending} style={styles.submit}>
                {pending ? (
                  <ActivityIndicator color="#f9de4a" />
                ) : (
                  <Text style={styles.submitLabel}>Sign in</Text>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="you@company.com"
                placeholderTextColor="#71717a"
                style={styles.input}
              />
              <Pressable onPress={send} disabled={pending} style={styles.submit}>
                {pending ? (
                  <ActivityIndicator color="#f9de4a" />
                ) : (
                  <Text style={styles.submitLabel}>{submitLabel}</Text>
                )}
              </Pressable>
              <Pressable onPress={() => router.replace(alternateHref)}>
                <Text style={styles.alternate}>{alternateLabel}</Text>
              </Pressable>
              <Text style={styles.footnote}>{footnote}</Text>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    borderWidth: 2,
    borderColor: '#f9de4a',
    borderRadius: 28,
    padding: 24,
    gap: 12,
    backgroundColor: '#ffffff',
  },
  back: {
    color: '#52525b',
    fontFamily: FontFamily.medium,
    fontSize: 14,
  },
  badge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    backgroundColor: '#050604',
    color: '#f9de4a',
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  title: {
    color: '#050604',
    fontFamily: FontFamily.bold,
    fontSize: 28,
    lineHeight: 32,
  },
  subtitle: {
    color: '#52525b',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  error: {
    color: '#b91c1c',
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    marginTop: 8,
    color: '#050604',
    fontFamily: FontFamily.semibold,
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    color: '#050604',
  },
  code: {
    textAlign: 'center',
    letterSpacing: 6,
    fontSize: 24,
  },
  submit: {
    marginTop: 4,
    backgroundColor: '#050604',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitLabel: {
    color: '#f9de4a',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  alternate: {
    textAlign: 'center',
    color: '#050604',
    fontFamily: FontFamily.semibold,
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  footnote: {
    textAlign: 'center',
    color: '#71717a',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 18,
  },
});
