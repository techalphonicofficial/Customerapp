/**
 * Chat with the chauffeur of one trip leg (see /docs/customer, 11i).
 * Newer messages every 5 seconds while open and the app is in front,
 * and at once on a customer.chat_message push.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatTime, toLocalTime } from '../api';
import {
  PendingMessage,
  TripChatMessage,
  useAppConfigStore,
  useTripChatStore,
} from '../store';
import {
  Button,
  CenteredColumn,
  COLORS,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  useKeyboardSpace,
} from './ui';

const POLL_MS = 5000;

type Row =
  | { kind: 'message'; key: string; message: TripChatMessage; seen: boolean }
  | { kind: 'pending'; key: string; pending: PendingMessage };

/** One empty list, so the rows only change when the chat does. */
const NO_PENDING: PendingMessage[] = [];

const clock = (iso: string, timezone: string) => {
  const t = toLocalTime(new Date(iso), timezone);
  return formatTime(t.hour, t.minute);
};

type TripChatScreenProps = {
  bookingId: string;
  tripId: string;
  /** The chauffeur's name, when known. */
  title?: string;
  /** Booking number, "Return" … */
  eyebrow?: string;
  onBack: () => void;
};

const TripChatScreen = ({
  bookingId,
  tripId,
  title,
  eyebrow,
  onBack,
}: TripChatScreenProps) => {
  const insets = useSafeAreaInsets();
  const keyboardSpace = useKeyboardSpace();
  const timezone = useAppConfigStore(state => state.config.timezone);
  const chat = useTripChatStore(state => state.chats[tripId]);
  const load = useTripChatStore(state => state.load);
  const send = useTripChatStore(state => state.send);
  const retry = useTripChatStore(state => state.retry);
  const setVisible = useTripChatStore(state => state.setVisible);

  const [text, setText] = useState('');
  const [sendError, setSendError] = useState('');
  const listRef = useRef<FlatList<Row>>(null);

  const thread = chat?.thread ?? null;
  const pending = chat?.pending ?? NO_PENDING;
  const isOpen = thread?.open ?? false;
  const maxLength = thread?.maxLength || 4000;

  // Load on open, then newer messages every 5 s while the app is in front.
  useEffect(() => {
    setVisible(tripId);
    load(bookingId, tripId, true);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        load(bookingId, tripId);
      }
    }, POLL_MS);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        load(bookingId, tripId);
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
      setVisible(null);
    };
  }, [bookingId, tripId, load, setVisible]);

  const rows: Row[] = useMemo(() => {
    const messages = thread?.messages ?? [];
    const seenUpTo = thread?.otherSeenSeq ?? null;
    // "Seen" only under our newest message the chauffeur has read.
    const lastSeenMine =
      seenUpTo === null
        ? null
        : [...messages]
            .reverse()
            .find(message => message.mine && message.seq <= seenUpTo);
    return [
      ...messages.map(message => ({
        kind: 'message' as const,
        key: message.id,
        message,
        seen: lastSeenMine?.id === message.id,
      })),
      ...pending.map(item => ({
        kind: 'pending' as const,
        key: item.clientId,
        pending: item,
      })),
    ];
  }, [thread, pending]);

  // New messages, or the keyboard opened: show the newest message.
  useEffect(() => {
    if (rows.length > 0) {
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    }
  }, [rows.length, keyboardSpace]);

  const showSendError = (code: string | null, message: string) => {
    if (code === 'chat_closed') {
      return;
    }
    setSendError(
      code === 'message_too_long'
        ? `At most ${maxLength} characters.`
        : message,
    );
  };

  const handleSend = async () => {
    const body = text.trim();
    if (!body) {
      return;
    }
    setSendError('');
    setText('');
    const result = await send(bookingId, tripId, body);
    if (!result.ok) {
      if (result.code === 'message_too_long') {
        // Keep the text so it can be made shorter.
        setText(body);
      }
      showSendError(result.code, result.message);
    }
  };

  const handleRetry = async (clientId: string) => {
    setSendError('');
    const result = await retry(bookingId, tripId, clientId);
    if (!result.ok) {
      showSendError(result.code, result.message);
    }
  };

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === 'pending') {
      return (
        <View style={[styles.bubbleRow, styles.bubbleRowMine]}>
          <TouchableOpacity
            style={[styles.bubble, styles.bubbleMine, styles.bubblePending]}
            onPress={() =>
              item.pending.failed ? handleRetry(item.pending.clientId) : null
            }
            disabled={!item.pending.failed}
            activeOpacity={0.8}
            accessibilityRole={item.pending.failed ? 'button' : undefined}
          >
            <Text style={styles.bodyMine}>{item.pending.body}</Text>
          </TouchableOpacity>
          <Text
            style={[styles.under, item.pending.failed && styles.underFailed]}
          >
            {item.pending.failed ? 'Not sent, tap to retry' : 'Sending…'}
          </Text>
        </View>
      );
    }
    const { message, seen } = item;
    return (
      <View style={[styles.bubbleRow, message.mine && styles.bubbleRowMine]}>
        <View style={[styles.bubble, message.mine ? styles.bubbleMine : null]}>
          <Text style={message.mine ? styles.bodyMine : styles.body}>
            {message.body}
          </Text>
        </View>
        <Text style={styles.under}>
          {clock(message.at, timezone)}
          {seen ? ' · Seen' : ''}
        </Text>
      </View>
    );
  };

  const canSend = text.trim().length > 0;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader
        title={title || 'Your chauffeur'}
        eyebrow={eyebrow}
        onBack={onBack}
      />
      <Text style={styles.notice}>The Valiant office can read this chat.</Text>

      {chat?.error && !thread ? (
        <View style={styles.pad}>
          <ErrorCard
            message={chat.error}
            onAction={() => load(bookingId, tripId, true)}
          />
        </View>
      ) : null}

      {!thread && !chat?.error ? (
        <View style={styles.loading}>
          <ActivityIndicator color={COLORS.brandDark} />
        </View>
      ) : null}

      {thread ? (
        <FlatList
          ref={listRef}
          style={styles.flex}
          data={rows}
          keyExtractor={row => row.key}
          renderItem={renderRow}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {isOpen
                ? 'No messages yet. Write to your chauffeur here.'
                : 'No messages.'}
            </Text>
          }
        />
      ) : null}

      {thread && !isOpen ? (
        <View
          style={[
            styles.closed,
            { paddingBottom: Math.max(insets.bottom, 14) + 4 },
          ]}
        >
          <Text style={styles.closedTitle}>Chat closed</Text>
          <Text style={styles.closedText}>
            You can still read the messages.
          </Text>
        </View>
      ) : null}

      {thread && isOpen ? (
        <View
          style={[
            styles.composer,
            {
              paddingBottom: Math.max(insets.bottom, 12) + 4,
              marginBottom: keyboardSpace,
            },
          ]}
        >
          <CenteredColumn>
            {thread.closesAt ? (
              <Text style={styles.closesAt}>
                Open until {formatDateTime(thread.closesAt, timezone)}
              </Text>
            ) : null}
            {sendError ? (
              <Text style={styles.sendError}>{sendError}</Text>
            ) : null}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={text}
                onChangeText={value => {
                  setText(value);
                  if (sendError) {
                    setSendError('');
                  }
                }}
                placeholder="Message"
                placeholderTextColor={COLORS.placeholder}
                multiline
                maxLength={maxLength}
                accessibilityLabel="Message"
              />
              <Button
                variant="dark"
                label="Send"
                onPress={handleSend}
                disabled={!canSend}
              />
            </View>
          </CenteredColumn>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  pad: { padding: 18 },
  notice: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.muted,
    paddingVertical: 8,
    backgroundColor: COLORS.fill,
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Wide screens: the conversation sits in a centred 480 column.
  list: {
    padding: 16,
    gap: 10,
    flexGrow: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 32,
    alignSelf: 'center',
  },
  empty: {
    textAlign: 'center',
    fontSize: 14,
    color: COLORS.muted,
    marginTop: 40,
  },
  bubbleRow: { alignItems: 'flex-start', maxWidth: '82%' },
  bubbleRowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  bubbleMine: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 6,
  },
  bubblePending: { opacity: 0.7 },
  body: { fontSize: 15.5, lineHeight: 21, color: COLORS.ink },
  bodyMine: { fontSize: 15.5, lineHeight: 21, color: '#FFFFFF' },
  under: { fontSize: 11.5, color: COLORS.muted, marginTop: 3 },
  underFailed: { color: COLORS.error, fontWeight: '700' },
  closed: {
    paddingTop: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.card,
    alignItems: 'center',
  },
  closedTitle: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  closedText: { fontSize: 13.5, color: COLORS.muted, marginTop: 2 },
  composer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  closesAt: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    marginBottom: 4,
  },
  sendError: {
    fontSize: 13,
    color: COLORS.error,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.page,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 15.5,
    color: COLORS.ink,
  },
});

export default TripChatScreen;
