import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand, FontFamily, Spacing } from '@/constants/theme';
import {
  compactTime,
  createdToFeedItem,
  extractFirstUrl,
  greetingFor,
  loadComments,
  loadFeed,
  loadLinkPreview,
  loadViewer,
  postComment,
  postSubtitle,
  publishUpdate,
  setReaction,
  type FeedComment,
  type FeedItem,
  type LinkPreview,
  type ReactionCounts,
  type Viewer,
} from '@/lib/feed';

const TRAILING_PUNCTUATION_RE = /[).,;:!?\]}'"]+$/;

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function Avatar({
  name,
  picture,
  square,
  size = 40,
}: {
  name: string;
  picture?: string | null;
  square?: boolean;
  size?: number;
}) {
  const radius = square ? 6 : size / 2;
  if (picture) {
    return <Image source={{ uri: picture }} style={{ width: size, height: size, borderRadius: radius }} />;
  }
  return (
    <View
      style={[
        styles.fallbackAvatar,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: square ? Brand.yellow : '#5f6b80',
        },
      ]}>
      <Text style={[styles.fallbackAvatarText, { color: square ? Brand.black : Brand.white, fontSize: size * 0.32 }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

function BodyText({ body }: { body: string }) {
  const parts: { text: string; url: string | null }[] = [];
  const urls = /https?:\/\/[^\s<>"']+/g;
  let last = 0;
  for (const match of body.matchAll(urls)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: body.slice(last, start), url: null });
    const raw = match[0];
    const url = raw.replace(TRAILING_PUNCTUATION_RE, '');
    parts.push({ text: url, url });
    const trailing = raw.slice(url.length);
    if (trailing) parts.push({ text: trailing, url: null });
    last = start + raw.length;
  }
  if (last < body.length) parts.push({ text: body.slice(last), url: null });

  return (
    <Text style={styles.body}>
      {parts.map((part, index) =>
        part.url ? (
          <Text key={index} style={styles.link} onPress={() => Linking.openURL(part.url!)}>
            {part.text}
          </Text>
        ) : (
          <Text key={index}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

function LinkCard({ body }: { body?: string }) {
  const url = extractFirstUrl(body);
  const [preview, setPreview] = useState<LinkPreview | null | undefined>(undefined);

  useEffect(() => {
    if (!url) return;
    let active = true;
    loadLinkPreview(url).then((next) => {
      if (active) setPreview(next);
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!url || preview === null) return null;
  if (!preview) return <View style={styles.previewSkeleton} />;

  return (
    <Pressable onPress={() => Linking.openURL(preview.url)} style={styles.preview}>
      {preview.image_url ? (
        <Image source={{ uri: preview.image_url }} style={styles.previewImage} contentFit="cover" />
      ) : null}
      <View style={styles.previewCopy}>
        <Text style={styles.site}>{preview.site_name || 'External link'}</Text>
        {preview.title ? (
          <Text style={styles.previewTitle} numberOfLines={2}>
            {preview.title}
          </Text>
        ) : null}
        {preview.description ? (
          <Text style={styles.previewDescription} numberOfLines={2}>
            {preview.description}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function PostCard({ item, onCommentCount }: { item: FeedItem; onCommentCount?: (id: number, count: number) => void }) {
  const isOrg = item.type === 'org';
  const name = isOrg ? item.org?.name ?? 'Organisation' : item.author?.name ?? 'Someone';
  const picture = isOrg ? item.org?.logo : item.author?.profile_picture;
  const when = compactTime(item.created_at) || compactTime(item.value.occurred_at);
  const subtitle = [postSubtitle(item), when].filter(Boolean).join(' · ');
  const title = item.value.title?.trim();
  const body = item.value.body?.trim() ?? '';
  const titleStem = title?.endsWith('...') ? title.slice(0, -3) : title;
  const showTitle = Boolean(title && title !== 'Update' && titleStem && !body.startsWith(titleStem));

  const [reaction, setLocalReaction] = useState(item.viewer_reaction);
  const [counts, setCounts] = useState<ReactionCounts>(item.reaction_counts);
  const [commentCount, setCommentCount] = useState(item.comment_count);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<FeedComment[] | null>(null);
  const [alreadyCommented, setAlreadyCommented] = useState(Boolean(item.viewer_has_commented));
  const [draft, setDraft] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Follow the server's numbers when the feed reloads with new ones for this
  // post, adjusting state during render as React documents rather than in an
  // effect. Flattened to a string because `reaction_counts` is a fresh object
  // on every reload, so comparing the object would reset on every one.
  const fromServer = [
    item.id,
    item.viewer_reaction ?? '',
    item.reaction_counts.like,
    item.reaction_counts.insight,
    item.reaction_counts.congrats,
    item.comment_count,
  ].join(':');
  const [seen, setSeen] = useState(fromServer);
  if (seen !== fromServer) {
    setSeen(fromServer);
    setLocalReaction(item.viewer_reaction);
    setCounts(item.reaction_counts);
    setCommentCount(item.comment_count);
  }

  async function toggle(kind: 'like' | 'insight') {
    const next = reaction === kind ? null : kind;
    setLocalReaction(next);
    const result = await setReaction(item.id, next);
    if ('detail' in result) {
      setLocalReaction(reaction);
      return;
    }
    setCounts(result.reaction_counts);
  }

  async function openComments() {
    if (commentsOpen) {
      setCommentsOpen(false);
      return;
    }
    setCommentsOpen(true);
    if (comments) return;
    const result = await loadComments(item.id);
    if ('detail' in result) {
      setCommentError(result.detail);
      setComments([]);
      return;
    }
    setComments(result.items);
    setAlreadyCommented(result.viewerHasCommented);
  }

  async function sendComment() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setCommentError(null);
    const result = await postComment(item.id, body);
    setBusy(false);
    if ('detail' in result) {
      setCommentError(result.detail);
      return;
    }
    setComments((current) => [result, ...(current ?? [])]);
    setDraft('');
    setAlreadyCommented(true);
    setCommentCount((count) => {
      const next = count + 1;
      onCommentCount?.(item.id, next);
      return next;
    });
  }

  async function share() {
    const url = `https://beedero.com/feed?post=${item.id}`;
    const headline = showTitle ? title! : item.value.body?.trim() || 'Update on Beedero';
    const text = `${name}: ${headline.length > 160 ? `${headline.slice(0, 157)}...` : headline}`;
    await Share.share({ message: `${text}\n${url}`, url });
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Avatar name={name} picture={picture} square={isOrg} />
        <View style={styles.headerCopy}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {subtitle ? (
            <Text style={styles.meta} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {showTitle ? <Text style={styles.postTitle}>{title}</Text> : null}
      {item.value.body ? <BodyText body={item.value.body} /> : null}
      {item.value.image ? (
        <Image source={{ uri: item.value.image }} style={styles.postImage} contentFit="cover" />
      ) : null}
      <LinkCard body={item.value.body} />

      <View style={styles.actions}>
        <Action
          icon={reaction === 'like' ? 'thumbs-up' : 'thumbs-up-outline'}
          label="Relevant"
          count={counts.like}
          active={reaction === 'like'}
          onPress={() => toggle('like')}
        />
        <Action
          icon={reaction === 'insight' ? 'thumbs-down' : 'thumbs-down-outline'}
          label="Not for me"
          count={counts.insight}
          active={reaction === 'insight'}
          onPress={() => toggle('insight')}
        />
        <Action
          icon="chatbubble-outline"
          label="Comment"
          count={commentCount}
          active={commentsOpen}
          onPress={openComments}
        />
        <Action icon="share-social-outline" label="Share" onPress={share} />
      </View>

      {commentsOpen ? (
        <View style={styles.thread}>
          {commentError ? <Text style={styles.error}>{commentError}</Text> : null}
          {!comments && !commentError ? <ActivityIndicator color={Brand.yellow} /> : null}
          {comments?.map((comment) => (
            <View key={comment.id} style={styles.comment}>
              <Avatar name={comment.author_name} picture={comment.author_profile_picture} size={28} />
              <View style={styles.commentCopy}>
                <Text style={styles.commentName}>
                  {comment.author_name}{' '}
                  <Text style={styles.commentWhen}>{compactTime(comment.created_at)}</Text>
                </Text>
                <Text style={styles.commentBody}>{comment.body}</Text>
              </View>
            </View>
          ))}
          {alreadyCommented ? (
            <Text style={styles.meta}>You have already commented on this post.</Text>
          ) : (
            <View style={styles.commentComposer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Write a comment"
                placeholderTextColor="rgba(255,255,255,0.35)"
                style={styles.commentInput}
              />
              <Pressable onPress={sendComment} disabled={busy || !draft.trim()} style={styles.commentSend}>
                <Text style={styles.commentSendLabel}>{busy ? '…' : 'Send'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

function Action({
  icon,
  label,
  count,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  count?: number;
  active?: boolean;
  onPress: () => void;
}) {
  const color = active ? Brand.yellow : 'rgba(255,255,255,0.45)';
  return (
    <Pressable onPress={onPress} style={styles.action} hitSlop={6}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={[styles.actionLabel, { color }]}>
        {label}
        {count ? <Text style={styles.actionCount}> {count}</Text> : null}
      </Text>
    </Pressable>
  );
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export default function FeedScreen() {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [viewer, setViewer] = useState<Viewer>({ name: '', picture: null, postedToday: false });
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const loadingMore = useRef(false);

  function apply(page: Awaited<ReturnType<typeof loadFeed>>, who: Viewer) {
    setViewer(who);
    if ('detail' in page) {
      setError(page.detail);
      setItems([]);
      setCursor(null);
      return;
    }
    setError(null);
    setItems(page.items);
    setCursor(page.nextCursor);
  }

  useEffect(() => {
    // The fetch is started here and the state set in the callback:
    // react-hooks/set-state-in-effect rejects an effect that calls a
    // component function which sets state, however deep behind an await.
    let live = true;
    Promise.all([loadFeed(), loadViewer()]).then(([page, who]) => {
      if (live) apply(page, who);
    });
    return () => {
      live = false;
    };
  }, []);

  async function refresh() {
    setRefreshing(true);
    const [page, who] = await Promise.all([loadFeed(), loadViewer()]);
    apply(page, who);
    setRefreshing(false);
  }

  async function loadMore() {
    if (!cursor || loadingMore.current || !items) return;
    loadingMore.current = true;
    const page = await loadFeed(cursor);
    loadingMore.current = false;
    if ('detail' in page) return;
    const seen = new Set(items.map((item) => item.id));
    const fresh = page.items.filter((item) => !seen.has(item.id));
    if (fresh.length === 0 || page.nextCursor === cursor) {
      setCursor(null);
      return;
    }
    setItems((current) => [...(current ?? []), ...fresh]);
    setCursor(page.nextCursor);
  }

  async function publish() {
    const body = draft.trim();
    if (!body || posting || wordCount(body) > 100) return;
    setPosting(true);
    setPostError(null);
    const result = await publishUpdate(body);
    setPosting(false);
    if ('detail' in result) {
      setPostError(result.detail);
      return;
    }
    const item = createdToFeedItem(result.item, viewer);
    setItems((current) => [item, ...(current ?? []).filter((row) => row.id !== item.id)]);
    setViewer((current) => ({ ...current, postedToday: true }));
    setDraft('');
    setComposing(false);
  }

  const words = wordCount(draft);
  const overLimit = words > 100;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={items ?? []}
          keyExtractor={(item) => `${item.type}-${item.id}`}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Brand.yellow} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <Image
                  source={require('../../../assets/brand/icons/icon-192.png')}
                  style={styles.mark}
                  contentFit="cover"
                />
                <Text style={styles.wordmark}>Beedero</Text>
              </View>
              <Text style={styles.kicker}>Feed</Text>
              <Text style={styles.title}>{greetingFor(viewer.name)}</Text>

              {viewer.postedToday ? (
                <View style={styles.composerClosed}>
                  <Avatar name={viewer.name || 'You'} picture={viewer.picture} size={36} />
                  <Text style={styles.composerClosedText}>You have already shared an update today.</Text>
                </View>
              ) : composing ? (
                <View style={styles.composer}>
                  <View style={styles.composerWho}>
                    <Avatar name={viewer.name || 'You'} picture={viewer.picture} size={32} />
                    <Text style={styles.composerName}>{viewer.name || 'You'}</Text>
                  </View>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    autoFocus
                    multiline
                    placeholder="What is worth sharing today? Links go here too."
                    placeholderTextColor="rgba(255,255,255,0.35)"
                    style={styles.composerInput}
                  />
                  <LinkCard body={draft} />
                  <View style={styles.composerBar}>
                    <Text style={[styles.wordCount, overLimit && styles.wordCountOver]}>
                      {words} / 100 words
                    </Text>
                    <View style={styles.composerActions}>
                      <Pressable onPress={() => { setComposing(false); setPostError(null); }} hitSlop={8}>
                        <Text style={styles.cancel}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={publish}
                        disabled={posting || !draft.trim() || overLimit}
                        style={[styles.postButton, (posting || !draft.trim() || overLimit) && styles.postButtonOff]}>
                        <Text style={styles.postButtonLabel}>{posting ? '…' : 'Post'}</Text>
                      </Pressable>
                    </View>
                  </View>
                  {postError ? <Text style={styles.error}>{postError}</Text> : null}
                </View>
              ) : (
                <Pressable onPress={() => setComposing(true)} style={styles.composerClosed}>
                  <Avatar name={viewer.name || 'You'} picture={viewer.picture} size={36} />
                  <Text style={styles.composerPrompt}>Share an update with the people who matter...</Text>
                </Pressable>
              )}

              {error ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>Could not load the feed</Text>
                  <Text style={styles.emptyBody}>{error}</Text>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            items === null ? (
              <ActivityIndicator color={Brand.yellow} style={styles.spinner} />
            ) : error ? (
              <View />
            ) : (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>Nothing here yet</Text>
                <Text style={styles.emptyBody}>
                  Follow a person or an organisation and their posts will land in this feed.
                </Text>
              </View>
            )
          }
          renderItem={({ item, index }) => {
            const showSuggested = Boolean(item.is_suggested && (index === 0 || !items?.[index - 1]?.is_suggested));
            return (
              <View style={styles.item}>
                {showSuggested ? <Text style={styles.suggested}>Recommended</Text> : null}
                <PostCard item={item} />
              </View>
            );
          }}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Brand.bg },
  flex: { flex: 1 },
  list: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: 120,
  },
  item: { marginTop: Spacing.three },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  mark: { width: 28, height: 28, borderRadius: 8 },
  wordmark: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  kicker: {
    color: Brand.yellow,
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  title: {
    color: Brand.white,
    fontFamily: FontFamily.bold,
    fontSize: 32,
    lineHeight: 36,
    marginTop: -8,
  },
  composerClosed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: 'rgba(255,255,255,0.035)',
    padding: Spacing.three,
  },
  composerPrompt: {
    flex: 1,
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 15,
  },
  composerClosedText: {
    flex: 1,
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  composer: {
    borderWidth: 1,
    borderColor: 'rgba(249,222,74,0.45)',
    backgroundColor: Brand.surface,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  composerWho: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  composerName: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 15 },
  composerInput: {
    minHeight: 88,
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  composerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  wordCount: { color: 'rgba(255,255,255,0.35)', fontFamily: FontFamily.medium, fontSize: 12 },
  wordCountOver: { color: Brand.danger },
  cancel: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.semibold, fontSize: 14 },
  postButton: { backgroundColor: Brand.yellow, paddingHorizontal: 14, paddingVertical: 8 },
  postButtonOff: { opacity: 0.45 },
  postButtonLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 14 },
  card: {
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: 'rgba(255,255,255,0.025)',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  headerCopy: { flex: 1, minWidth: 0 },
  name: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 16 },
  meta: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 13, marginTop: 2 },
  postTitle: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 17, lineHeight: 24 },
  body: { color: 'rgba(255,255,255,0.85)', fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 24 },
  link: { color: Brand.yellow, fontFamily: FontFamily.semibold },
  postImage: { width: '100%', height: 180 },
  preview: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  previewSkeleton: {
    height: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  previewImage: { width: 88, height: 88 },
  previewCopy: { flex: 1, paddingVertical: 8, paddingRight: 10, paddingLeft: 10, gap: 2 },
  site: {
    color: 'rgba(255,255,255,0.4)',
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  previewTitle: { color: Brand.white, fontFamily: FontFamily.semibold, fontSize: 14 },
  previewDescription: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 16 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: Brand.border,
    paddingTop: Spacing.three,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionLabel: { fontFamily: FontFamily.bold, fontSize: 13 },
  actionCount: { fontFamily: FontFamily.medium, opacity: 0.6 },
  thread: { gap: Spacing.three, borderTopWidth: 1, borderTopColor: Brand.border, paddingTop: Spacing.three },
  comment: { flexDirection: 'row', gap: Spacing.two },
  commentCopy: { flex: 1, gap: 2 },
  commentName: { color: Brand.white, fontFamily: FontFamily.bold, fontSize: 13 },
  commentWhen: { color: 'rgba(255,255,255,0.35)', fontFamily: FontFamily.regular },
  commentBody: { color: 'rgba(255,255,255,0.75)', fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 21 },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  commentInput: {
    flex: 1,
    color: Brand.white,
    fontFamily: FontFamily.regular,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Brand.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  commentSend: { backgroundColor: Brand.yellow, paddingHorizontal: 12, paddingVertical: 8 },
  commentSendLabel: { color: Brand.black, fontFamily: FontFamily.bold, fontSize: 13 },
  suggested: {
    color: 'rgba(255,255,255,0.4)',
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: Spacing.two,
  },
  empty: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 16,
    backgroundColor: Brand.surface,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  emptyTitle: { color: Brand.white, fontFamily: FontFamily.semibold, fontSize: 16 },
  emptyBody: { color: 'rgba(255,255,255,0.72)', fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 21 },
  error: { color: Brand.danger, fontFamily: FontFamily.regular, fontSize: 13 },
  spinner: { marginTop: Spacing.four },
  fallbackAvatar: { alignItems: 'center', justifyContent: 'center' },
  fallbackAvatarText: { fontFamily: FontFamily.bold },
});
