// Building blocks shared by the Profile pages, in the look of ui.tsx.
import React, { ComponentRef, ReactNode, useEffect, useRef } from 'react';
import {
  Keyboard,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, MAX_CONTENT_WIDTH, PageHeader, useKeyboardSpace } from '../ui';

/** Room kept between the typed-in field and the top of the keyboard. */
const KEYBOARD_GAP = 24;

/** Header + scrolling body; pull to refresh when `onRefresh` is given. */
export const ProfilePage = ({
  title,
  eyebrow,
  onBack,
  children,
  refreshing = false,
  onRefresh,
  bottomSpace = 24,
}: {
  title: string;
  eyebrow?: string;
  /** Without it (a tab screen) there is no back button. */
  onBack?: () => void;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Room under the content (more on a tab screen, for the tab bar). */
  bottomSpace?: number;
}) => {
  const insets = useSafeAreaInsets();
  // The app draws edge-to-edge, so Android does not make room for the
  // keyboard: keep that room under the content and scroll the field above it.
  const keyboard = useKeyboardSpace();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const reveal = (keyboardTop: number) => {
      const input = TextInput.State.currentlyFocusedInput();
      if (!input || !scrollRef.current) {
        return;
      }
      input.measureInWindow((_x, y, _width, height) => {
        const hidden = y + height + KEYBOARD_GAP - keyboardTop;
        if (hidden > 0) {
          scrollRef.current?.scrollTo({
            y: scrollY.current + hidden,
            animated: true,
          });
        }
      });
    };
    const show = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      event => {
        const top = event.endCoordinates.screenY;
        // Wait one frame: the room under the content is added first.
        setTimeout(() => reveal(top), ios ? 250 : 50);
      },
    );
    return () => show.remove();
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader title={title} eyebrow={eyebrow} onBack={onBack} />
      <ScrollView
        ref={scrollRef}
        onScroll={event => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: Math.max(insets.bottom, 20) + bottomSpace + keyboard,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.brandDark}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </View>
  );
};

/** Small grey capitals above a group. */
export const SectionLabel = ({ children }: { children: string }) => (
  <Text style={styles.sectionLabel}>{children}</Text>
);

/** White rounded box holding rows. */
export const Group = ({ children }: { children: ReactNode }) => (
  <View style={styles.group}>{children}</View>
);

export const Divider = () => <View style={styles.divider} />;

export const ChevronRight = () => <View style={styles.chevron} />;

/** A tappable row: title, optional subtitle, a value or chevron at the end. */
export const Row = ({
  title,
  subtitle,
  value,
  onPress,
  danger = false,
}: {
  title: string;
  subtitle?: string | null;
  value?: string | null;
  onPress?: () => void;
  danger?: boolean;
}) => {
  const body = (
    <>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, danger && styles.rowDanger]}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress ? <ChevronRight /> : null}
    </>
  );
  return onPress ? (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
    >
      {body}
    </TouchableOpacity>
  ) : (
    <View style={styles.row}>{body}</View>
  );
};

/** A plain line of text for empty lists and notes. */
export const Note = ({ children }: { children: ReactNode }) => (
  <Text style={styles.note}>{children}</Text>
);

/** Green "done" or red error line under a form. */
export const Message = ({
  text,
  tone,
}: {
  text: string;
  tone: 'success' | 'error';
}) =>
  text ? (
    <Text
      style={[
        styles.message,
        tone === 'success' ? styles.success : styles.error,
      ]}
    >
      {text}
    </Text>
  ) : null;

export const profileStyles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 6,
  },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    backgroundColor: COLORS.page,
    paddingHorizontal: 14,
    fontSize: 16,
    color: COLORS.ink,
    marginBottom: 14,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  // Wide screens: a centred column, 480 wide inside the padding.
  content: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
    padding: 18,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.muted,
    marginTop: 10,
    marginLeft: 4,
  },
  group: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: COLORS.line, marginLeft: 16 },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15.5, fontWeight: '600', color: COLORS.ink },
  rowDanger: { color: COLORS.error },
  rowSubtitle: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  rowValue: {
    maxWidth: '45%',
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.brandDark,
  },
  chevron: {
    width: 9,
    height: 9,
    borderRightWidth: 2,
    borderTopWidth: 2,
    borderColor: COLORS.placeholder,
    transform: [{ rotate: '45deg' }],
    marginRight: 4,
  },
  note: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
    paddingVertical: 24,
  },
  message: { fontSize: 13.5, marginTop: 4 },
  success: { color: COLORS.success },
  error: { color: COLORS.error },
});
