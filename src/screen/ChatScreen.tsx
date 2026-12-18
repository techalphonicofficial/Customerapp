import React, { ComponentRef, ReactNode, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CHAT_SUGGESTIONS,
  ChatAction,
  ChatMessage,
  useAppConfigStore,
  useChatStore,
} from '../store';
import { useLoop } from './motion';
import {
  Button,
  CenteredColumn,
  Chip,
  COLORS,
  EnterView,
  MAX_CONTENT_WIDTH,
  PageHeader,
  useKeyboardSpace,
} from './ui';

type ChatScreenProps = {
  onBack: () => void;
  onStartBooking: () => void;
  onViewJourneys: () => void;
  onOpenTrip: (id: string) => void;
  onOpenLogin: () => void;
};

const ACTION_LABELS: Record<ChatAction['type'], string> = {
  book: 'Book a ride',
  trips: 'My Journeys',
  sign_in: 'Sign in',
  call: 'Call the office',
  email: 'Email the office',
  open_trip: 'Open trip',
};

const DOT_PHASES = [0, 0.25, 0.5];

const TypingDots = () => {
  const beat = useLoop(900);
  return (
    <View
      style={[styles.bubble, styles.helperBubble, styles.typing]}
      accessibilityLabel="Writing an answer"
    >
      {DOT_PHASES.map(phase => (
        <Animated.View
          key={phase}
          style={[
            styles.typingDot,
            {
              opacity: beat.interpolate({
                inputRange: [0, phase + 0.01, phase + 0.2, phase + 0.45, 1],
                outputRange: [0.3, 0.3, 1, 0.3, 0.3],
              }),
            },
          ]}
        />
      ))}
    </View>
  );
};

const HelperRow = ({ children }: { children: ReactNode }) => (
  <View style={styles.helperRow}>
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>VL</Text>
    </View>
    <View style={styles.helperColumn}>{children}</View>
  </View>
);

const ChatScreen = ({
  onBack,
  onStartBooking,
  onViewJourneys,
  onOpenTrip,
  onOpenLogin,
}: ChatScreenProps) => {
  const insets = useSafeAreaInsets();
  const { businessName, supportPhone, supportEmail } = useAppConfigStore(
    state => state.config,
  );
  const messages = useChatStore(state => state.messages);
  const isReplying = useChatStore(state => state.isReplying);
  const ask = useChatStore(state => state.ask);
  const [draft, setDraft] = useState('');
  const keyboardSpace = useKeyboardSpace();
  const [linkError, setLinkError] = useState('');
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const send = (text: string) => {
    if (!text.trim() || isReplying) {
      return;
    }
    setDraft('');
    setLinkError('');
    ask(text);
  };

  const handleAction = (action: ChatAction) => {
    setLinkError('');
    switch (action.type) {
      case 'book':
        return onStartBooking();
      case 'trips':
        return onViewJourneys();
      case 'sign_in':
        return onOpenLogin();
      case 'open_trip':
        return onOpenTrip(action.tripId);
      case 'call':
        Linking.openURL(`tel:${supportPhone.replace(/[^+\d]/g, '')}`).catch(
          () => setLinkError(`Please call us at ${supportPhone}.`),
        );
        return;
      case 'email': {
        const questions = messages
          .filter(message => message.from === 'customer')
          .map(message => message.text)
          .join('\n');
        Linking.openURL(
          `mailto:${supportEmail}?subject=${encodeURIComponent(
            'Help with my ride',
          )}&body=${encodeURIComponent(questions)}`,
        ).catch(() => setLinkError(`Please email us at ${supportEmail}.`));
      }
    }
  };

  const isAvailable = ({ type }: ChatAction) =>
    type === 'call'
      ? Boolean(supportPhone)
      : type === 'email'
      ? Boolean(supportEmail)
      : true;

  const renderMessage = (item: ChatMessage) =>
    item.from === 'customer' ? (
      <EnterView
        key={item.id}
        fromX={30}
        style={[styles.bubble, styles.customerBubble]}
      >
        <Text style={styles.customerText}>{item.text}</Text>
      </EnterView>
    ) : (
      <EnterView key={item.id} fromY={16}>
        <HelperRow>
          <View style={[styles.bubble, styles.helperBubble]}>
            <Text style={styles.helperText}>{item.text}</Text>
          </View>
          {item.actions.length > 0 ? (
            <View style={styles.actions}>
              {item.actions.filter(isAvailable).map(action => (
                <Button
                  key={action.type}
                  variant="secondary"
                  size="sm"
                  label={ACTION_LABELS[action.type]}
                  onPress={() => handleAction(action)}
                />
              ))}
            </View>
          ) : null}
        </HelperRow>
      </EnterView>
    );

  const paddingBottom = Math.max(insets.bottom, 12) + 4;
  const canSend = draft.trim().length > 0 && !isReplying;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader title="Help Chat" eyebrow={businessName} onBack={onBack} />
      <View style={styles.flex}>
        <ScrollView
          ref={listRef}
          style={styles.flex}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
        >
          <HelperRow>
            <View style={[styles.bubble, styles.helperBubble]}>
              <Text style={styles.helperText}>
                Hello! I am the automatic helper of {businessName}. Ask me about
                trips, prices or airport pickup.
              </Text>
            </View>
            <Text style={styles.note}>
              The office does not see this chat. To reach a person, call or
              email us.
            </Text>
          </HelperRow>
          {messages.map(renderMessage)}
          {isReplying ? (
            <HelperRow>
              <TypingDots />
            </HelperRow>
          ) : null}
          {linkError ? <Text style={styles.linkError}>{linkError}</Text> : null}
        </ScrollView>

        <View
          style={[
            styles.composer,
            { paddingBottom, marginBottom: keyboardSpace },
          ]}
        >
          <CenteredColumn style={styles.composerColumn}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.suggestions}
            >
              {CHAT_SUGGESTIONS.map(suggestion => (
                <Chip
                  key={suggestion}
                  label={suggestion}
                  selected={false}
                  onPress={() => send(suggestion)}
                />
              ))}
            </ScrollView>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Type your question"
                placeholderTextColor={COLORS.placeholder}
                accessibilityLabel="Your question"
                maxLength={300}
                returnKeyType="send"
                submitBehavior="submit"
                onSubmitEditing={() => send(draft)}
              />
              <Pressable
                style={[styles.send, !canSend && styles.sendOff]}
                onPress={() => send(draft)}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel="Send"
              >
                <View style={styles.sendHead} />
                <View style={styles.sendShaft} />
              </Pressable>
            </View>
          </CenteredColumn>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  // Wide screens: the conversation sits in a centred 480 column.
  list: {
    padding: 16,
    gap: 14,
    flexGrow: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 32,
    alignSelf: 'center',
  },
  helperRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  helperColumn: { flex: 1, alignItems: 'flex-start' },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '800', color: COLORS.goldLight },
  bubble: {
    maxWidth: '88%',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  helperBubble: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  helperText: { fontSize: 15, lineHeight: 22, color: COLORS.text },
  customerBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.brand,
    borderTopRightRadius: 6,
  },
  customerText: { fontSize: 15, lineHeight: 22, color: '#FFFFFF' },
  note: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.muted,
    marginTop: 8,
    marginHorizontal: 4,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  typing: { flexDirection: 'row', gap: 6, paddingVertical: 17 },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.brand,
  },
  linkError: { fontSize: 13.5, color: COLORS.error },
  composer: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: 10,
  },
  composerColumn: { maxWidth: MAX_CONTENT_WIDTH + 32, gap: 10 },
  suggestions: { paddingHorizontal: 16, gap: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 18,
    backgroundColor: COLORS.fill,
    fontSize: 15.5,
    color: COLORS.ink,
  },
  // Icon button: 48 x 48 touch area.
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendOff: { opacity: 0.4 },
  sendHead: {
    width: 11,
    height: 11,
    borderTopWidth: 2.4,
    borderLeftWidth: 2.4,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    marginBottom: -11,
  },
  sendShaft: {
    width: 2.4,
    height: 17,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
});

export default ChatScreen;
