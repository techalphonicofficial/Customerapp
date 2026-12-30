/** Home: the last finished trip, one tap from booking it again. */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuthStore, useTripsStore } from '../store';
import type { Booking } from '../store';
import type { TripBooking } from '../store/useTripsStore';
import { COLORS, PressScale } from './ui';

/** The newest completed trip; null when there is none. */
export const lastTrip = (bookings: Booking[]) =>
  bookings
    .filter(item => item.status === 'completed' && item.trips.length > 0)
    .sort(
      (a, b) =>
        new Date(b.trips[0].pickupAt).getTime() -
        new Date(a.trips[0].pickupAt).getTime(),
    )[0] ?? null;

const shortName = (address: string) => address.split(',')[0].trim();

const BookAgainCard = ({
  onBookAgain,
  onOpen,
}: {
  onBookAgain: (booking: TripBooking) => void;
  /** When the trip cannot be loaded: its own screen, with a retry. */
  onOpen: (bookingId: string) => void;
}) => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const { items, isLoaded, isLoading } = useTripsStore(
    state => state.lists.completed,
  );
  const fetchTrips = useTripsStore(state => state.fetchTrips);
  const fetchTrip = useTripsStore(state => state.fetchTrip);
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    if (isAuthenticated && !isLoaded && !isLoading) {
      fetchTrips('completed');
    }
  }, [isAuthenticated, isLoaded, isLoading, fetchTrips]);

  const booking = isAuthenticated ? lastTrip(items) : null;
  if (!booking) {
    return null;
  }
  const { pickup, dropoff } = booking.trips[0];

  const handlePress = async () => {
    setIsOpening(true);
    try {
      onBookAgain(await fetchTrip(booking.id));
    } catch {
      onOpen(booking.id);
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <PressScale
      style={styles.card}
      onPress={handlePress}
      disabled={isOpening}
      accessibilityLabel={`Book again: ${pickup.address}`}
    >
      <View style={styles.texts}>
        <Text style={styles.label}>YOUR LAST TRIP</Text>
        <Text style={styles.route} numberOfLines={2}>
          {shortName(pickup.address)}
          {dropoff ? ` → ${shortName(dropoff.address)}` : ' · by the hour'}
        </Text>
      </View>
      <View style={styles.button}>
        {isOpening ? (
          <ActivityIndicator size="small" color={COLORS.goldLight} />
        ) : (
          <Text style={styles.buttonText}>Book again</Text>
        )}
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
  texts: { flex: 1 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.brandDark,
  },
  route: {
    marginTop: 3,
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '700',
    color: COLORS.ink,
  },
  button: {
    minWidth: 104,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brand,
  },
  buttonText: { fontSize: 13.5, fontWeight: '700', color: COLORS.goldLight },
});

export default BookAgainCard;
