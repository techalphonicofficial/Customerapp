/**
 * In-app banner for a push that arrives while the app is open
 * (/docs/customer, "Notifications"). Slides in at the top, hides itself after
 * about 5 seconds; a tap opens data.screen like a tapped push and marks it read.
 * Rendered from App.tsx above every screen.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearPushNotification } from '../notifications/ring';
import { openPushData } from '../notifications/push';
import { PushBanner as Banner, usePushStore } from '../store/usePushStore';
import { SOFT_LANDING } from './motion';
import { COLORS } from './ui';

const SHOW_MS = 5000;

const PushBanner = () => {
  const insets = useSafeAreaInsets();
  const banner = usePushStore(state => state.banner);
  const hideBanner = usePushStore(state => state.hideBanner);
  // Keeps the last banner on screen while it slides away.
  const [shown, setShown] = useState<Banner | null>(null);
  const slide = useRef(new Animated.Value(0)).current;

  const close = useCallback(() => {
    Animated.timing(slide, {
      toValue: 0,
      duration: 260,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setShown(null);
      }
    });
    hideBanner();
  }, [hideBanner, slide]);

  useEffect(() => {
    if (!banner) {
      return;
    }
    setShown(banner);
    Animated.timing(slide, {
      toValue: 1,
      duration: 420,
      easing: SOFT_LANDING,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(close, SHOW_MS);
    return () => clearTimeout(timer);
  }, [banner, close, slide]);

  // Swipe up to dismiss.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy < -8,
      onPanResponderRelease: (_, g) => {
        if (g.dy < -20) {
          closeRef.current();
        }
      },
    }),
  ).current;

  if (!shown) {
    return null;
  }

  const handlePress = () => {
    clearPushNotification(shown.id);
    close();
    openPushData(shown.data);
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { top: insets.top + 8 },
        {
          opacity: slide,
          transform: [
            {
              translateY: slide.interpolate({
                inputRange: [0, 1],
                outputRange: [-140, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        {...pan.panHandlers}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${shown.title}. ${shown.body}`}
        accessibilityHint="Opens the notification"
      >
        <View style={styles.dot} />
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={1}>
            {shown.title}
          </Text>
          {shown.body ? (
            <Text style={styles.body} numberOfLines={2}>
              {shown.body}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 1000,
    elevation: 1000,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: COLORS.brand,
    borderWidth: 1,
    borderColor: 'rgba(201, 164, 106, 0.45)',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  pressed: { opacity: 0.9 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.gold,
  },
  texts: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.goldLight },
  body: {
    fontSize: 13.5,
    lineHeight: 19,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 2,
  },
});

export default PushBanner;
