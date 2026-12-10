import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily, Spacing } from '@/constants/theme';
import {
  loadConversations,
  loadThread,
  sendThreadMessage,
  type ChatMessage,
  type Conversation,
  type Inbox,
} from '@/lib/messages';

function initial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

function Avatar({ name, picture }: { name: string; picture: string | null }) {
  if (picture) {
    return <Image source={{ uri: picture }} style={styles.avatar} />;
  }
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{initial(name)}</Text>
    </View>
  );
}

export default function MessagesScreen() {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [open, setOpen] = useState<Conversation | null>(null);
  const [thread, setThread] = useState<ChatMessage[] | null>(null);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const threadScroller = useRef<ScrollViewInstance>(null);
  const latestIdRef = useRef(0);

  const refreshInbox = useCallback(() => {
    loadConversations().then(setInbox);
  }, []);

  useEffect(() => {
    let active = true;
    loadConversations().then((next) => {
      if (active) setInbox(next);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    latestIdRef.current = thread?.reduce((max, item) => Math.max(max, item.id), 0) ?? 0;
  }, [thread]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const pull = () => {
      if (AppState.currentState !== 'active') return;
      const after = latestIdRef.current > 0 ? latestIdRef.current : undefined;
      loadThread(open.id, { quiet: true, after }).then((result) => {
        if (!active || !Array.isArray(result) || result.length === 0) return;
        setThread((current) => {
          const byId = new Map((current ?? []).map((item) => [item.id, item]));
          for (const item of result) byId.set(item.id, item);
          return [...byId.values()].sort((a, b) => a.id - b.id);
        });
      });
    };
    const timer = setInterval(pull, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open]);

  useEffect(() => {
    threadScroller.current?.scrollToEnd({ animated: true });
  }, [thread?.length]);

  async function openConversation(conversation: Conversation) {
    setOpen(conversation);
    setThread(null);
    setThreadError(null);
    setDraft('');
    const result = await loadThread(conversation.id);
    if (Array.isArray(result)) setThread(result);
    else setThreadError(result.detail);
  }

  async function send() {
    if (!open) return;
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setDraft('');
    const result = await sendThreadMessage(open.id, body);
    setSending(false);
    if ('detail' in result) {
      setThreadError(result.detail);
      setDraft(body);
      return;
    }
    setThread((items) => [...(items ?? []), result]);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={64}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={require('../../../assets/brand/icons/icon-192.png')}
              style={styles.mark}
              contentFit="cover"
            />
            <Text style={styles.wordmark}>Beedero</Text>
          </View>
          {open ? (
            <Pressable onPress={() => { setOpen(null); refreshInbox(); }} hitSlop={8}>
              <Text style={styles.back}>All messages</Text>
            </Pressable>
          ) : null}
          <Text style={styles.title}>{open ? open.name : 'Messages'}</Text>
          {!open ? (
            <Text style={styles.subtitle}>
              Conversations with people you&apos;re connected to, and with co-founder matches.
            </Text>
          ) : null}
        </View>

        {open ? (
          <>
            <ScrollView ref={threadScroller} contentContainerStyle={styles.thread}>
              {threadError ? <Text style={styles.error}>{threadError}</Text> : null}
              {!thread && !threadError ? <ActivityIndicator color={Brand.yellow} /> : null}
              {thread?.map((message) => (
                <View key={message.id} style={message.mine ? styles.mine : styles.theirs}>
                  <Text style={message.mine ? styles.mineText : styles.theirsText}>{message.body}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={`Message ${open.name.split(' ')[0]}`}
                placeholderTextColor="rgba(255,255,255,0.35)"
                style={styles.input}
              />
              <Pressable onPress={send} disabled={sending || !draft.trim()} style={styles.send}>
                <Text style={styles.sendLabel}>{sending ? '…' : 'Send'}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            {!inbox ? <ActivityIndicator color={Brand.yellow} /> : null}
            {inbox && !inbox.ok ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Could not load messages</Text>
                <Text style={styles.cardBody}>{inbox.detail}</Text>
              </View>
            ) : null}
            {inbox?.ok && inbox.items.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>No conversations</Text>
                <Text style={styles.cardBody}>
                  A connection request, or a mutual co-founder yes, opens a thread here.
                </Text>
              </View>
            ) : null}
            {inbox?.ok
              ? inbox.items.map((conversation) => (
                  <Pressable
                    key={conversation.id}
                    onPress={() => openConversation(conversation)}
                    style={styles.row}>
                    <Avatar name={conversation.name} picture={conversation.picture} />
                    <View style={styles.rowText}>
                      <Text style={styles.name}>{conversation.name}</Text>
                      {conversation.preview ? (
                        <Text style={styles.preview} numberOfLines={1}>
                          {conversation.preview}
                        </Text>
                      ) : null}
                    </View>
                    {conversation.unread > 0 ? <View style={styles.unread} /> : null}
                  </Pressable>
                ))
              : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Brand.bg },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.two,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  mark: { width: 28, height: 28, borderRadius: 8 },
  wordmark: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  back: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.medium, fontSize: 14 },
  title: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 32, lineHeight: 36 },
  subtitle: {
    color: 'rgba(255,255,255,0.72)',
    fontFamily: FontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  list: { padding: Spacing.four, paddingBottom: 120, gap: Spacing.two },
  card: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardTitle: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  cardBody: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#5e7d70',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  rowText: { flex: 1, gap: 2 },
  name: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  preview: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 14 },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.yellow },
  thread: { padding: Spacing.four, paddingBottom: 24, gap: 8 },
  mine: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    backgroundColor: Brand.yellow,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  mineText: { color: Brand.black, fontFamily: FontFamily.medium, fontSize: 15, lineHeight: 20 },
  theirs: {
    alignSelf: 'flex-start',
    maxWidth: '80%',
    backgroundColor: Brand.elevated,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  theirsText: { color: Brand.white, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 20 },
  error: { color: '#f87171', fontFamily: FontFamily.regular, fontSize: 14 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    marginBottom: 72,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  input: {
    flex: 1,
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  send: {
    backgroundColor: Brand.yellow,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 14 },
});
