import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily } from '@/constants/theme';
import { loadMyProfile, saveMyProfile, type LoadedProfile, type ProfileLoad } from '@/lib/auth';
import { COUNTRIES } from '@/lib/countries';

const TABS = ['Profile', 'Insights', 'My posts', 'Find a Co-Founder'] as const;

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function Avatar({ name, picture, size }: { name: string; picture: string | null; size: number }) {
  if (picture) {
    return <Image source={{ uri: picture }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View style={[styles.initials, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.initialsText, { fontSize: size * 0.32 }]}>{initials(name)}</Text>
    </View>
  );
}

function countryLabel(code: string): string {
  return COUNTRIES.find(([value]) => value === code)?.[1] ?? '';
}

function ProfileEditor({
  profile,
  onClose,
  onSaved,
}: {
  profile: LoadedProfile;
  onClose: () => void;
  onSaved: (next: LoadedProfile) => void;
}) {
  const [fullName, setFullName] = useState(profile.nameLocked ? profile.name : '');
  const [headline, setHeadline] = useState(profile.headline);
  const [city, setCity] = useState(profile.city);
  const [country, setCountry] = useState(profile.country);
  const [bio, setBio] = useState(profile.bio);
  const [picking, setPicking] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const countries = COUNTRIES.filter(([, label]) =>
    label.toLowerCase().includes(countryQuery.trim().toLowerCase()),
  );

  async function save() {
    if (saving) return;
    if (!profile.nameLocked && !fullName.trim()) {
      setError('Add your name.');
      return;
    }
    if (!headline.trim()) {
      setError('Add a headline.');
      return;
    }
    setSaving(true);
    setError(null);
    const saved = await saveMyProfile({
      fullName: profile.nameLocked ? undefined : fullName,
      headline,
      city,
      country,
      bio,
    });
    if ('detail' in saved) {
      setSaving(false);
      setError(saved.detail);
      return;
    }
    const next = await loadMyProfile();
    setSaving(false);
    if (!next.ok) {
      setError(next.detail);
      return;
    }
    onSaved(next);
  }

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.editorSafe}>
        <View style={styles.editorBar}>
          <Pressable onPress={picking ? () => setPicking(false) : onClose} hitSlop={8}>
            <Text style={styles.editorCancel}>{picking ? 'Back' : 'Cancel'}</Text>
          </Pressable>
          <Text style={styles.editorTitle}>{picking ? 'Country' : 'Edit profile'}</Text>
          {picking ? (
            <View style={styles.editorSaveSpacer} />
          ) : (
            <Pressable onPress={save} disabled={saving} hitSlop={8}>
              <Text style={styles.editorSave}>{saving ? 'Saving…' : 'Save'}</Text>
            </Pressable>
          )}
        </View>

        {picking ? (
          <View style={styles.editorBody}>
            <TextInput
              value={countryQuery}
              onChangeText={setCountryQuery}
              placeholder="Search countries"
              placeholderTextColor="rgba(255,255,255,0.35)"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <FlatList
              data={countries}
              keyExtractor={([code]) => code}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: [code, label] }) => (
                <Pressable
                  onPress={() => {
                    setCountry(code);
                    setPicking(false);
                    setCountryQuery('');
                  }}
                  style={styles.countryRow}>
                  <Text style={[styles.countryName, code === country && styles.countryOn]}>{label}</Text>
                </Pressable>
              )}
            />
          </View>
        ) : (
          <KeyboardAvoidingView
            style={styles.editorBody}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.editorForm} keyboardShouldPersistTaps="handled">
              {profile.nameLocked ? (
                <>
                  <Text style={styles.lockedName}>{profile.name}</Text>
                  <Text style={styles.lockedHint}>Your name stays as it is. Verification is tied to it.</Text>
                </>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>Full name</Text>
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    style={styles.input}
                    maxLength={200}
                  />
                </>
              )}
              <Text style={styles.fieldLabel}>Headline</Text>
              <TextInput
                value={headline}
                onChangeText={setHeadline}
                placeholder="What you do, in one line"
                placeholderTextColor="rgba(255,255,255,0.35)"
                style={styles.input}
                maxLength={200}
              />
              <Text style={styles.fieldLabel}>City</Text>
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="Lisboa"
                placeholderTextColor="rgba(255,255,255,0.35)"
                style={styles.input}
                maxLength={80}
              />
              <Text style={styles.fieldLabel}>Country</Text>
              <Pressable onPress={() => setPicking(true)} style={styles.input}>
                <Text style={country ? styles.inputText : styles.placeholder}>
                  {country ? countryLabel(country) : 'Select a country'}
                </Text>
              </Pressable>
              <Text style={styles.fieldLabel}>Bio</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="What you're building, what you've done, what you're looking for."
                placeholderTextColor="rgba(255,255,255,0.35)"
                style={[styles.input, styles.bioInput]}
                multiline
                maxLength={2600}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

export default function ProfileScreen() {
  const [result, setResult] = useState<ProfileLoad | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Profile');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let active = true;
    loadMyProfile().then((next) => {
      if (active) setResult(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const profile: LoadedProfile | null = result?.ok ? result : null;
  const name = profile?.name || 'My profile';

  async function share() {
    if (!result?.ok || !result.handle) return;
    await Share.share({ message: `https://beedero.com/p/${result.handle}` });
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.wordmark}>
            BEEDERO<Text style={styles.period}>.</Text>
          </Text>
          <View style={styles.headerActions}>
            <View style={styles.iconButton}>
              <Ionicons name="notifications-outline" size={18} color="rgba(255,255,255,0.75)" />
            </View>
            <Avatar name={name} picture={profile?.picture ?? null} size={36} />
          </View>
        </View>

        <View style={styles.card}>
          {!result ? (
            <ActivityIndicator color={Brand.yellow} />
          ) : !result.ok ? (
            <Text style={styles.error}>{result.detail}</Text>
          ) : (
            <>
              <View style={styles.identity}>
                <View>
                  <Avatar name={result.name} picture={result.picture} size={72} />
                  <View style={styles.camera}>
                    <Ionicons name="camera" size={14} color={Brand.black} />
                  </View>
                </View>
                <View style={styles.identityText}>
                  <Text style={styles.eyebrow}>My profile</Text>
                  <Text style={styles.name}>{result.name}</Text>
                  {result.headline ? <Text style={styles.headline}>{result.headline}</Text> : null}
                  <Text style={styles.meta}>
                    {[result.location, result.site].filter(Boolean).join(' · ') || result.email}
                  </Text>
                </View>
              </View>

              <View style={styles.actions}>
                <Pressable onPress={share} style={styles.ghostButton}>
                  <Ionicons name="share-outline" size={14} color="rgba(255,255,255,0.7)" />
                  <Text style={styles.ghostLabel}>Share profile</Text>
                </Pressable>
                <Pressable onPress={() => setEditing(true)} style={styles.yellowButton}>
                  <Ionicons name="pencil" size={14} color={Brand.yellow} />
                  <Text style={styles.yellowLabel}>Edit profile</Text>
                </Pressable>
              </View>

              {result.bio ? <Text style={styles.bio}>{result.bio}</Text> : null}
            </>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {TABS.map((item) => {
            const active = item === tab;
            return (
              <Pressable key={item} onPress={() => setTab(item)} style={active ? styles.tabActive : styles.tab}>
                <Text style={active ? styles.tabActiveLabel : styles.tabLabel}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {tab === 'Profile' && result?.ok ? (
          <>
            <View style={styles.card}>
              <Text style={styles.eyebrow}>Import</Text>
              <Text style={styles.sectionTitle}>From LinkedIn</Text>
              <Text style={styles.sectionBody}>
                Bring your experience, education and skills from your own LinkedIn data. You review everything
                before it is saved.
              </Text>
              <View style={styles.importButton}>
                <Ionicons name="download-outline" size={14} color={Brand.black} />
                <Text style={styles.importLabel}>Import</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.eyebrow}>Professional record</Text>
              <Text style={styles.experienceTitle}>Experience.</Text>
              {result.records.map((record) => (
                <View key={record.id} style={styles.record}>
                  <Text style={styles.recordTitle}>{record.title}</Text>
                  {record.place ? <Text style={styles.recordPlace}>{record.place}</Text> : null}
                  {record.when ? <Text style={styles.recordWhen}>{record.when}</Text> : null}
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      {editing && result?.ok ? (
        <ProfileEditor
          profile={result}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            setResult(next);
            setEditing(false);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Brand.bg,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 120,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wordmark: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 18,
    letterSpacing: 0.4,
  },
  period: {
    color: Brand.yellow,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  initials: {
    backgroundColor: '#68738a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
  },
  card: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.025)',
    padding: 20,
    gap: 8,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  camera: {
    position: 'absolute',
    left: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Brand.yellow,
    borderWidth: 2,
    borderColor: Brand.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  name: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  headline: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.regular,
    fontSize: 15,
    lineHeight: 20,
  },
  meta: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  ghostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  ghostLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  yellowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(249,222,74,0.6)',
  },
  yellowLabel: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  bio: {
    marginTop: 8,
    borderLeftWidth: 2,
    borderLeftColor: Brand.yellow,
    paddingLeft: 12,
    color: 'rgba(255,255,255,0.72)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  tabs: {
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tabActive: {
    backgroundColor: Brand.yellow,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tabLabel: {
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.medium,
    fontSize: 13,
  },
  tabActiveLabel: {
    color: Brand.black,
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  sectionTitle: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 22,
    letterSpacing: -0.3,
  },
  experienceTitle: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 32,
    letterSpacing: -0.4,
  },
  sectionBody: {
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  importButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: Brand.yellow,
    paddingHorizontal: 16,
    height: 36,
  },
  importLabel: {
    color: Brand.black,
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  record: {
    marginTop: 14,
    gap: 2,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingTop: 14,
  },
  recordTitle: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  recordPlace: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.regular,
    fontSize: 13,
  },
  recordWhen: {
    color: 'rgba(255,255,255,0.4)',
    fontFamily: FontFamily.regular,
    fontSize: 12,
  },
  error: {
    color: '#f87171',
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  editorSafe: {
    flex: 1,
    backgroundColor: Brand.bg,
  },
  editorBody: {
    flex: 1,
  },
  editorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  editorCancel: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.medium,
    fontSize: 15,
  },
  editorTitle: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 16,
  },
  editorSave: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  editorSaveSpacer: {
    width: 64,
  },
  editorForm: {
    padding: 16,
    gap: 8,
    paddingBottom: 48,
  },
  lockedName: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 22,
  },
  lockedHint: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  fieldLabel: {
    marginTop: 8,
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.bold,
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  inputText: {
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  placeholder: {
    color: 'rgba(255,255,255,0.35)',
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  bioInput: {
    minHeight: 140,
    textAlignVertical: 'top',
  },
  countryRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  countryName: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  countryOn: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
  },
});
