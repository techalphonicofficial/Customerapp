import React, { useEffect, useRef } from 'react';
import { Animated, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatMoney } from '../api';
import { Booking, useAppConfigStore } from '../store';
import { useLoop } from './motion';
import { Button, COLORS, EnterView, MAX_CONTENT_WIDTH } from './ui';

type BookingSuccessProps = { booking: Booking; onDone: () => void };

const BookingSuccess = ({ booking, onDone }: BookingSuccessProps) => {
  const insets = useSafeAreaInsets();
  const { timezone, currency } = useAppConfigStore(state => state.config);
  const scale = useRef(new Animated.Value(0)).current;
  const ring = useLoop(1600, false, 300);
  const isConfirmed = booking.status === 'confirmed';

  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      tension: 60,
      friction: 6,
      delay: 120,
      useNativeDriver: true,
    }).start();
  }, [scale]);

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top, paddingBottom: insets.bottom + 20 },
      ]}
    >
      <StatusBar barStyle="dark-content" />
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.ring,
            {
              opacity: ring.interpolate({
                inputRange: [0, 1],
                outputRange: [0.5, 0],
              }),
              transform: [
                {
                  scale: ring.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 2.1],
                  }),
                },
              ],
            },
          ]}
        />
        <Animated.View style={[styles.badge, { transform: [{ scale }] }]}>
          <Text style={styles.check}>✓</Text>
        </Animated.View>
        <EnterView fromY={24} delay={260} style={styles.texts}>
          <Text style={styles.title}>
            {isConfirmed ? 'You are booked!' : 'We received your request'}
          </Text>
          <Text style={styles.subtitle}>
            {isConfirmed
              ? 'Your chauffeur is reserved.'
              : 'The office will confirm your trip soon.'}
          </Text>
          <View style={styles.card}>
            <Text style={styles.number}>{booking.number}</Text>
            <Text style={styles.line}>
              {formatDateTime(booking.pickupAt, timezone)}
            </Text>
            <Text style={styles.line}>{booking.vehicle.name}</Text>
            <Text style={styles.line}>
              {booking.price
                ? `${formatMoney(booking.price.total)} ${currency}`
                : 'Price on request'}
            </Text>
          </View>
        </EnterView>
      </View>
      <Button
        fullWidth
        style={styles.column}
        label="View my journeys"
        onPress={onDone}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.brandTint, paddingHorizontal: 18 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  // Wide screens: content and button in a centred 480 column.
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  ring: {
    width: 92,
    height: 92,
    marginBottom: -92,
    borderRadius: 46,
    backgroundColor: COLORS.brand,
  },
  badge: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  check: { fontSize: 46, lineHeight: 54, fontWeight: '800', color: '#FFFFFF' },
  texts: {
    alignItems: 'center',
    marginTop: 28,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
  },
  title: {
    fontSize: 27,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  subtitle: { fontSize: 15, color: COLORS.muted, marginTop: 6 },
  card: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 5,
    marginTop: 28,
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.card,
  },
  number: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.brandDark,
    marginBottom: 4,
  },
  line: { fontSize: 15, color: COLORS.text },
});

export default BookingSuccess;
