/**
 * Home: the ride that is on now ("Your chauffeur is on the way"), one tap from
 * the live map. Nothing when no ride is on.
 */
import React, { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useAuthStore, useTripsStore } from '../store';
import { usePushStore } from '../store/usePushStore';
import { TRIP_STATUS_TEXT } from './TripLegCard';
import { COLORS, PressScale } from './ui';

/** Without a push (switched off) the card still comes. */
const REFRESH_MS = 60000;
/** A ride can go live from this long before its pickup. */
const SOON_MS = 6 * 3600000;

const LiveTripCard = ({ onOpen }: { onOpen: (bookingId: string) => void }) => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const bookings = useTripsStore(state => state.lists.upcoming.items);
  const isLoaded = useTripsStore(state => state.lists.upcoming.isLoaded);
  const isLoading = useTripsStore(state => state.lists.upcoming.isLoading);
  const fetchTrips = useTripsStore(state => state.fetchTrips);
  const refreshTrips = useTripsStore(state => state.refreshTrips);
  const hasGuestTrips = useTripsStore(state => state.guestTrips.length > 0);
  const bookingUpdate = usePushStore(state => state.bookingUpdate);
  const canHaveTrips = isAuthenticated || hasGuestTrips;

  // At the start, after a push about a booking, and back in the app.
  useEffect(() => {
    if (!canHaveTrips) {
      return;
    }
    refreshTrips('upcoming');
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshTrips('upcoming');
      }
    });
    return () => sub.remove();
  }, [canHaveTrips, bookingUpdate, refreshTrips]);

  // Booking, paying or cancelling empties the list: load it again.
  useEffect(() => {
    if (canHaveTrips && !isLoaded && !isLoading) {
      fetchTrips('upcoming');
    }
  }, [canHaveTrips, fetchTrips, isLoaded, isLoading]);

  const isSoon = bookings.some(booking =>
    booking.trips.some(
      leg =>
        leg.live || new Date(leg.pickupAt).getTime() - Date.now() < SOON_MS,
    ),
  );
  useEffect(() => {
    if (!canHaveTrips || !isSoon) {
      return;
    }
    const timer = setInterval(() => refreshTrips('upcoming'), REFRESH_MS);
    return () => clearInterval(timer);
  }, [canHaveTrips, isSoon, refreshTrips]);

  const booking = bookings.find(item => item.trips.some(leg => leg.live));
  const leg = booking?.trips.find(item => item.live);
  if (!canHaveTrips || !booking || !leg) {
    return null;
  }
  const car = leg.car
    ? `${[leg.car.colour, leg.car.make, leg.car.model]
        .filter(Boolean)
        .join(' ')} · ${leg.car.plate}`
    : leg.chauffeur?.name;
  return (
    <PressScale
      style={styles.card}
      onPress={() => onOpen(booking.id)}
      accessibilityLabel={`${TRIP_STATUS_TEXT[leg.status]}. Open the live map`}
    >
      <View style={styles.dot} />
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {TRIP_STATUS_TEXT[leg.status]}
        </Text>
        {car ? (
          <Text style={styles.text} numberOfLines={1}>
            {car}
          </Text>
        ) : null}
      </View>
      <View style={styles.track}>
        <Text style={styles.trackText}>Track</Text>
      </View>
    </PressScale>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.card,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.success,
  },
  texts: { flex: 1 },
  title: { fontSize: 15.5, fontWeight: '700', color: COLORS.ink },
  text: { marginTop: 2, fontSize: 13, color: COLORS.muted },
  track: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: COLORS.brand,
  },
  trackText: { fontSize: 13.5, fontWeight: '700', color: COLORS.goldLight },
});

export default LiveTripCard;
