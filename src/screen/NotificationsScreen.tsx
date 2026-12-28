/**
 * The bell: every notification of this customer, newest first
 * (see /docs/customer, 12b). Tapping a row marks it read and opens
 * the screen in its data, like tapping the push does.
 */
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime } from '../api';
import {
  AppNotification,
  useAppConfigStore,
  useNotificationsStore,
} from '../store';
import {
  COLORS,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  Skeleton,
} from './ui';

type NotificationsScreenProps = {
  /** True while the page is on screen: reload each time it opens. */
  visible: boolean;
  onBack: () => void;
  /** Open what the row points to (data.screen and its ids). */
  onOpen: (item: AppNotification) => void;
};

const NotificationsScreen = ({
  visible,
  onBack,
  onOpen,
}: NotificationsScreenProps) => {
  const insets = useSafeAreaInsets();
  const timezone = useAppConfigStore(state => state.config.timezone);
  const items = useNotificationsStore(state => state.items);
  const unread = useNotificationsStore(state => state.unread);
  const isLoading = useNotificationsStore(state => state.isLoading);
  const isLoaded = useNotificationsStore(state => state.isLoaded);
  const error = useNotificationsStore(state => state.error);
  const nextCursor = useNotificationsStore(state => state.nextCursor);
  const fetch = useNotificationsStore(state => state.fetch);
  const markRead = useNotificationsStore(state => state.markRead);

  useEffect(() => {
    if (visible) {
      fetch();
    }
  }, [visible, fetch]);

  const handlePress = (item: AppNotification) => {
    if (!item.read) {
      markRead([item.id]);
    }
    onOpen(item);
  };

  const renderItem = ({ item }: { item: AppNotification }) => (
    <TouchableOpacity
      style={[styles.row, !item.read && styles.rowUnread]}
      onPress={() => handlePress(item)}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${item.read ? '' : 'Unread. '}${item.title}. ${
        item.body
      }`}
    >
      <View style={[styles.dot, item.read && styles.dotRead]} />
      <View style={styles.flex}>
        <Text style={[styles.title, !item.read && styles.titleUnread]}>
          {item.title}
        </Text>
        {item.body ? <Text style={styles.body}>{item.body}</Text> : null}
        <Text style={styles.time}>
          {formatDateTime(item.createdAt, timezone)}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const showSkeleton = !isLoaded && isLoading && items.length === 0;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader
        title="Notifications"
        eyebrow={
          unread > 0
            ? `${unread} unread`
            : isLoaded
            ? 'All caught up'
            : undefined
        }
        onBack={onBack}
        action={
          // Mark all as read: a check in the header, grey when none is unread.
          <TouchableOpacity
            style={[styles.markAll, unread <= 0 && styles.markAllOff]}
            onPress={() => markRead()}
            disabled={unread <= 0}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Mark all as read"
            accessibilityState={{ disabled: unread <= 0 }}
          >
            <View
              style={[
                styles.check,
                {
                  borderColor:
                    unread > 0 ? COLORS.brandDark : COLORS.placeholder,
                },
              ]}
            />
          </TouchableOpacity>
        }
      />

      {showSkeleton ? (
        <View style={styles.list}>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Math.max(insets.bottom, 20) + 20 },
          ]}
          onEndReached={() => {
            if (nextCursor) {
              fetch(true);
            }
          }}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isLoaded && isLoading && items.length > 0}
              onRefresh={() => fetch()}
              tintColor={COLORS.brandDark}
            />
          }
          ListHeaderComponent={
            error ? (
              <ErrorCard message={error} onAction={() => fetch()} />
            ) : undefined
          }
          ListEmptyComponent={
            isLoaded && !error ? (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>No notifications yet</Text>
                <Text style={styles.emptyText}>
                  Updates about your trips will show here.
                </Text>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            nextCursor && isLoading ? (
              <ActivityIndicator style={styles.more} color={COLORS.brandDark} />
            ) : undefined
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  markAll: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markAllOff: { opacity: 0.55 },
  check: {
    width: 8,
    height: 14,
    borderRightWidth: 2.4,
    borderBottomWidth: 2.4,
    transform: [{ rotate: '45deg' }],
    marginTop: -3,
  },
  // Wide screens: a centred 480 column (+ the side padding).
  list: {
    padding: 16,
    gap: 10,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 32,
    alignSelf: 'center',
  },
  skeleton: { height: 86, borderRadius: 18 },
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  rowUnread: { borderColor: COLORS.brandBorder, backgroundColor: '#FFFDF8' },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    marginTop: 6,
    backgroundColor: COLORS.gold,
  },
  dotRead: { backgroundColor: 'transparent' },
  title: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  titleUnread: { fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20, color: COLORS.text, marginTop: 3 },
  time: { fontSize: 12, color: COLORS.muted, marginTop: 6 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 6 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  emptyText: { fontSize: 14, color: COLORS.muted, textAlign: 'center' },
  more: { marginVertical: 16 },
});

export default NotificationsScreen;
