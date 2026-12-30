import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatMoney } from '../api';
import {
  Booking,
  BookingStatus,
  TRIP_TYPE_LABELS,
  TripTab,
  useAppConfigStore,
  useAuthStore,
  useTripsStore,
} from '../store';
import { SoftHeader, Segmented } from './motion';
import { paymentMethodText } from './payments';
import { BookingPromoRow } from './promo';
import {
  Button,
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PressScale,
  Skeleton,
} from './ui';
import { TRIP_STATUS_TEXT } from './TripLegCard';

type JourneysScreenProps = {
  onOpenLogin: () => void;
  onOpenTrip: (id: string) => void;
  onStartBooking: () => void;
};

const TABS: { key: TripTab; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending_approval: 'Awaiting office',
  awaiting_customer: 'Price ready',
  awaiting_payment: 'Waiting for payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  declined: 'Declined',
};

const JourneysScreen = ({
  onOpenLogin,
  onOpenTrip,
  onStartBooking,
}: JourneysScreenProps) => {
  const insets = useSafeAreaInsets();
  const config = useAppConfigStore(state => state.config);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const [tab, setTab] = useState<TripTab>('upcoming');
  const list = useTripsStore(state => state.lists[tab]);
  const fetchTrips = useTripsStore(state => state.fetchTrips);

  // Also reloads after sign-in, sign-out, booking or cancelling, because
  // those reset the lists.
  useEffect(() => {
    if (!list.isLoaded) {
      fetchTrips(tab);
    }
  }, [fetchTrips, list.isLoaded, tab]);

  // Back in the app: trips the office booked meanwhile show up.
  const refreshTrips = useTripsStore(state => state.refreshTrips);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshTrips(tab);
      }
    });
    return () => sub.remove();
  }, [refreshTrips, tab]);

  const renderTrip = ({ item, index }: { item: Booking; index: number }) => {
    const firstTrip = item.trips[0];
    const liveLeg = item.trips.find(leg => leg.live);
    const isOver = item.status === 'cancelled' || item.status === 'declined';
    const isWaiting = item.status === 'awaiting_payment';
    return (
      <EnterView fromY={22} delay={Math.min(index, 5) * 60}>
        <PressScale style={styles.trip} onPress={() => onOpenTrip(item.id)}>
          <View style={styles.tripTop}>
            <Text style={styles.tripNumber}>
              {item.number} · {TRIP_TYPE_LABELS[item.type]}
            </Text>
            <View
              style={[
                styles.status,
                isOver && styles.statusOver,
                isWaiting && styles.statusWaiting,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  isOver && styles.statusTextOver,
                  isWaiting && styles.statusTextWaiting,
                ]}
              >
                {liveLeg
                  ? TRIP_STATUS_TEXT[liveLeg.status]
                  : STATUS_LABELS[item.status]}
              </Text>
            </View>
          </View>
          <Text style={styles.tripDate}>
            {formatDateTime(item.pickupAt, config.timezone)}
          </Text>
          {firstTrip ? (
            <View style={styles.route}>
              <View style={styles.timeline}>
                <View style={styles.dot} />
                {firstTrip.dropoff ? (
                  <>
                    <View style={styles.routeLine} />
                    <View style={styles.square} />
                  </>
                ) : null}
              </View>
              <View style={styles.addresses}>
                <Text style={styles.address} numberOfLines={1}>
                  {firstTrip.pickup.address}
                </Text>
                {firstTrip.dropoff ? (
                  <Text style={styles.address} numberOfLines={1}>
                    {firstTrip.dropoff.address}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
          <View style={styles.tripFooter}>
            {item.vehicle.photoUrl ? (
              <Image
                source={{ uri: item.vehicle.photoUrl }}
                style={styles.thumb}
                resizeMode="cover"
              />
            ) : null}
            <Text style={styles.vehicle} numberOfLines={1}>
              {item.vehicle.name}
            </Text>
            <View style={styles.priceBox}>
              <Text style={styles.price}>
                {item.price
                  ? `${formatMoney(item.price.total)} ${config.currency}`
                  : 'Price on request'}
              </Text>
              {item.promo ? (
                <BookingPromoRow promo={item.promo} compact />
              ) : null}
              {item.paymentMethod === 'in_car' ||
              item.paymentMethod === 'invoice' ? (
                <Text style={styles.payMethod} numberOfLines={1}>
                  {paymentMethodText(item)}
                </Text>
              ) : null}
            </View>
          </View>
        </PressScale>
      </EnterView>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <SoftHeader>
        <Text style={styles.eyebrow}>{config.businessName.toUpperCase()}</Text>
        <Text style={styles.pageTitle}>My Journeys</Text>
        <Segmented
          onBrand
          items={TABS}
          value={tab}
          onChange={next => {
            setTab(next);
            if (next !== tab) {
              fetchTrips(next);
            }
          }}
        />
      </SoftHeader>

      <FlatList
        key={tab}
        data={list.items}
        keyExtractor={item => item.id}
        renderItem={renderTrip}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(insets.bottom, 20) + 112 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={list.isLoading && list.isLoaded}
            onRefresh={() => fetchTrips(tab)}
          />
        }
        onEndReached={() => fetchTrips(tab, true)}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {!isAuthenticated ? (
              <View style={styles.signIn}>
                <View style={styles.flex}>
                  <Text style={styles.signInTitle}>See all your trips</Text>
                  <Text style={styles.signInText}>
                    Sign in to see trips booked with your number.
                  </Text>
                </View>
                <Button
                  variant="dark"
                  size="sm"
                  label="Sign in"
                  onPress={onOpenLogin}
                />
              </View>
            ) : null}
            {list.error ? (
              <ErrorCard
                message={list.error}
                onAction={() => fetchTrips(tab)}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !list.isLoaded ? (
            <View style={styles.skeletons}>
              <Skeleton style={styles.skeleton} />
              <Skeleton style={styles.skeleton} />
            </View>
          ) : list.error ? undefined : (
            <EnterView fromY={16} style={styles.empty}>
              <Text style={styles.emptyTitle}>No {tab} trips</Text>
              <Text style={styles.emptyText}>
                {tab === 'upcoming'
                  ? 'Your next ride will show up here.'
                  : `Your ${tab} rides will show up here.`}
              </Text>
              {tab === 'upcoming' ? (
                <Button
                  style={styles.emptyButton}
                  label="Book a ride"
                  onPress={onStartBooking}
                />
              ) : null}
            </EnterView>
          )
        }
        ListFooterComponent={
          list.isLoading && list.nextCursor ? (
            <ActivityIndicator color={COLORS.brand} />
          ) : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  thumb: { width: 72, height: 48, borderRadius: 12 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.goldLight,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  // Wide screens: a centred 480 column (+ the side padding).
  list: {
    paddingHorizontal: 18,
    paddingTop: 16,
    gap: 14,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  listHeader: { gap: 14 },
  signIn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  signInTitle: { fontSize: 14.5, fontWeight: '700', color: COLORS.ink },
  signInText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.muted,
    marginTop: 2,
  },

  trip: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  tripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  tripNumber: {
    flexShrink: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  status: {
    backgroundColor: COLORS.brandTint,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusOver: { backgroundColor: COLORS.errorTint },
  statusText: { fontSize: 11.5, fontWeight: '700', color: COLORS.brandDark },
  statusTextOver: { color: COLORS.error },
  statusWaiting: { backgroundColor: '#FFF1D6' },
  statusTextWaiting: { color: '#8A5A00' },
  tripDate: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 14,
  },
  route: { flexDirection: 'row' },
  timeline: {
    width: 12,
    alignItems: 'center',
    paddingVertical: 5,
    marginRight: 10,
  },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.brand },
  routeLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: '#D5D9E2',
    marginVertical: 4,
  },
  square: {
    width: 8,
    height: 8,
    borderRadius: 2,
    backgroundColor: COLORS.gold,
  },
  addresses: { flex: 1, gap: 12 },
  address: { fontSize: 14, lineHeight: 19, color: COLORS.text },
  tripFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#ECEEF3',
    marginTop: 14,
    paddingTop: 14,
  },
  vehicle: { flex: 1, fontSize: 13, color: COLORS.muted },
  price: { fontSize: 14.5, fontWeight: '700', color: COLORS.ink },
  payMethod: { fontSize: 11.5, color: COLORS.muted, maxWidth: 160 },
  priceBox: { alignItems: 'flex-end', gap: 2 },
  skeletons: { gap: 14 },
  skeleton: { height: 180, borderRadius: 20 },
  empty: { alignItems: 'center', paddingTop: 52, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.ink },
  emptyText: { fontSize: 14, color: COLORS.muted, marginBottom: 14 },
  emptyButton: { alignSelf: 'center' },
});

export default JourneysScreen;
