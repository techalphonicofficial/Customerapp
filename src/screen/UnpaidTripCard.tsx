/**
 * Home: a booking that still waits for its online payment, with the time left
 * before it is cancelled. Nothing when every booking is paid.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuthStore, useTripsStore } from '../store';
import type { Booking } from '../store';
import { leftText } from './payments';
import { COLORS, PressScale } from './ui';

const deadlineOf = (booking: Booking) =>
  booking.payment?.payBy
    ? new Date(booking.payment.payBy).getTime()
    : Number.POSITIVE_INFINITY;

/** The unpaid booking with the least time left; null when there is none. */
export const unpaidTrip = (bookings: Booking[], now: number) =>
  bookings
    .filter(
      booking =>
        booking.status === 'awaiting_payment' &&
        Boolean(booking.payment?.action) &&
        deadlineOf(booking) > now,
    )
    .sort((a, b) => (deadlineOf(a) < deadlineOf(b) ? -1 : 1))[0] ?? null;

const UnpaidTripCard = ({
  onOpen,
}: {
  onOpen: (bookingId: string) => void;
}) => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const hasGuestTrips = useTripsStore(state => state.guestTrips.length > 0);
  // LiveTripCard, next to this one, keeps the list fresh.
  const bookings = useTripsStore(state => state.lists.upcoming.items);
  const refreshTrips = useTripsStore(state => state.refreshTrips);
  const [now, setNow] = useState(Date.now());

  const isWaiting = bookings.some(item => item.status === 'awaiting_payment');
  useEffect(() => {
    if (!isWaiting) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const booking = unpaidTrip(bookings, now);
  const deadline = booking ? deadlineOf(booking) : Number.POSITIVE_INFINITY;

  // Time is up: the office cancels the booking, so load the list again.
  useEffect(() => {
    if (!Number.isFinite(deadline)) {
      return;
    }
    const timer = setTimeout(
      () => refreshTrips('upcoming'),
      Math.max(0, deadline - Date.now()) + 1000,
    );
    return () => clearTimeout(timer);
  }, [deadline, refreshTrips]);

  if (!booking || !(isAuthenticated || hasGuestTrips)) {
    return null;
  }
  const isCardOnly = booking.payment?.action === 'add_card';
  const left = Number.isFinite(deadline) ? leftText(deadline - now) : null;
  return (
    <PressScale
      style={styles.card}
      onPress={() => onOpen(booking.id)}
      accessibilityLabel={`${booking.number} is not paid yet. Open it to pay`}
    >
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {isCardOnly ? 'Card needed' : 'Payment pending'} · {booking.number}
        </Text>
        {left ? <Text style={styles.left}>{left}</Text> : null}
        <Text style={styles.text} numberOfLines={2}>
          {left
            ? 'Finish in time or the booking is cancelled'
            : 'Finish the payment to confirm your booking'}
        </Text>
      </View>
      <View style={styles.pay}>
        <Text style={styles.payText}>
          {isCardOnly ? 'Add card' : 'Pay now'}
        </Text>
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
    borderWidth: 1,
    borderColor: '#F3D9A4',
    backgroundColor: '#FFF6E5',
  },
  texts: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  left: {
    marginTop: 2,
    fontSize: 18,
    fontWeight: '700',
    color: '#7A4A00',
    fontVariant: ['tabular-nums'],
  },
  text: { marginTop: 2, fontSize: 12.5, lineHeight: 17, color: '#7A4A00' },
  pay: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    justifyContent: 'center',
    backgroundColor: COLORS.brandDark,
  },
  payText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
});

export default UnpaidTripCard;
