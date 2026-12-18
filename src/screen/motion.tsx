// Motion and surface pieces shared by the screens. Everything runs on the
// native driver, so it stays smooth while JavaScript is busy.
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  ImageSourcePropType,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Fast start, long soft landing. */
export const SOFT_LANDING = Easing.bezier(0.16, 1, 0.3, 1);

// People who turn animations off in the phone settings get no endless motion.
let prefersReducedMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  ?.then(enabled => {
    prefersReducedMotion = enabled;
  })
  .catch(() => {});

/** 0 -> 1, again and again (or back and forth with `yoyo`). */
export const useLoop = (duration: number, yoyo = false, pause = 0) => {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }
    const to = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration,
        easing: yoyo ? Easing.inOut(Easing.sin) : Easing.inOut(Easing.quad),
        useNativeDriver: true,
      });
    const loop = Animated.loop(
      Animated.sequence(yoyo ? [to(1), to(0)] : [to(1), Animated.delay(pause)]),
    );
    loop.start();
    return () => loop.stop();
  }, [duration, pause, value, yoyo]);
  return value;
};

/** Springs to 1 while `active`, back to 0 otherwise. */
export const useSpring = (active: boolean) => {
  const value = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(value, {
      toValue: active ? 1 : 0,
      damping: 28,
      stiffness: 240,
      mass: 0.9,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  }, [active, value]);
  return value;
};

/** The page underneath steps back while another page is on top of it. */
export const Recede = ({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const progress = useSpring(active);
  return (
    <Animated.View
      style={[
        styles.flex,
        style,
        {
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -46],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0.93],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};

/** A photo that drifts slowly closer and back, like a film shot. */
export const KenBurns = ({
  source,
  onError,
}: {
  source: ImageSourcePropType;
  /** A photo from the web did not load (use another one). */
  onError?: () => void;
}) => {
  const drift = useLoop(12000, true);
  return (
    <Animated.Image
      source={source}
      resizeMode="cover"
      fadeDuration={0}
      onError={onError}
      style={[
        StyleSheet.absoluteFill,
        styles.fill,
        {
          transform: [
            {
              scale: drift.interpolate({
                inputRange: [0, 1],
                outputRange: [1.02, 1.14],
              }),
            },
          ],
        },
      ]}
    />
  );
};

/** A band of light that sweeps across its parent now and then. */
export const Sheen = () => {
  const sweep = useLoop(1300, false, 2400);
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
      <Animated.View
        style={[
          styles.sheen,
          {
            transform: [
              {
                translateX: sweep.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-160, 460],
                }),
              },
              { rotate: '18deg' },
            ],
          },
        ]}
      />
    </View>
  );
};

/** Shakes its content when a new message appears. */
export const Shake = ({
  message,
  children,
}: {
  message: string | null;
  children: ReactNode;
}) => {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!message) {
      return;
    }
    const step = (toValue: number) =>
      Animated.timing(x, { toValue, duration: 55, useNativeDriver: true });
    Animated.sequence([10, -9, 7, -5, 3, 0].map(step)).start();
  }, [message, x]);
  return (
    <Animated.View style={{ transform: [{ translateX: x }] }}>
      {children}
    </Animated.View>
  );
};

/** Pops once each time `active` turns on. */
export const Pop = ({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active) {
      return;
    }
    scale.setValue(0.82);
    Animated.spring(scale, {
      toValue: 1,
      tension: 180,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, [active, scale]);
  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
};

/** Moves gently up and down, to invite a tap or a scroll. */
export const Float = ({ children }: { children: ReactNode }) => {
  const bob = useLoop(900, true);
  return (
    <Animated.View
      style={{
        transform: [
          {
            translateY: bob.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 7],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
};

/**
 * A section that rises into place as it is scrolled into view. `offset` is
 * where its parent starts inside the scroll content.
 */
export const Reveal = ({
  scrollY,
  offset,
  viewport,
  children,
}: {
  scrollY: Animated.Value;
  offset: number;
  viewport: number;
  children: ReactNode;
}) => {
  const [top, setTop] = useState<number | null>(null);
  const start = offset + (top ?? 0) - viewport * 0.97;
  const progress = scrollY.interpolate({
    inputRange: [start, start + viewport * 0.3],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      onLayout={event => setTop(event.nativeEvent.layout.y)}
      style={
        top === null
          ? undefined
          : {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [70, 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
              ],
            }
      }
    >
      {children}
    </Animated.View>
  );
};

/** Two or three choices with a thumb that slides to the chosen one. */
export const Segmented = <T extends string>({
  items,
  value,
  onChange,
  onBrand = false,
  style,
}: {
  items: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  /** Sits on a green header instead of a white page. */
  onBrand?: boolean;
  style?: StyleProp<ViewStyle>;
}) => {
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    items.findIndex(item => item.key === value),
  );
  const position = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.spring(position, {
      toValue: index,
      damping: 20,
      stiffness: 230,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [index, position]);

  const itemWidth = Math.max(0, (width - 10) / items.length);
  return (
    <View
      style={[styles.segments, onBrand && styles.segmentsOnBrand, style]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      <Animated.View
        style={[
          styles.thumb,
          onBrand && styles.thumbOnBrand,
          {
            width: itemWidth,
            transform: [{ translateX: Animated.multiply(position, itemWidth) }],
          },
        ]}
      />
      {items.map(item => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            style={styles.segment}
            onPress={() => onChange(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[
                styles.segmentText,
                onBrand && styles.segmentTextOnBrand,
                active && styles.segmentTextActive,
                active && onBrand && styles.segmentTextActiveOnBrand,
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/** The rounded green top of a page. */
export const SoftHeader = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.softHeader,
        { paddingTop: Math.max(insets.top, 16) + 12 },
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { width: '100%', height: '100%' },
  clip: { overflow: 'hidden', borderRadius: 16 },
  sheen: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 46,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  segments: {
    flexDirection: 'row',
    padding: 5,
    borderRadius: 18,
    backgroundColor: 'rgba(201, 164, 106, 0.1)',
  },
  segmentsOnBrand: { backgroundColor: 'rgba(255, 255, 255, 0.18)' },
  thumb: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 5,
    borderRadius: 14,
    backgroundColor: '#1C1C21',
  },
  thumbOnBrand: { backgroundColor: '#FFFFFF' },
  segment: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  segmentText: { fontSize: 14, fontWeight: '600', color: '#636977' },
  segmentTextOnBrand: { color: '#FFFFFF' },
  segmentTextActive: { color: '#FFFFFF', fontWeight: '700' },
  segmentTextActiveOnBrand: { color: '#17171A' },
  softHeader: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: '#1C1C21',
    backgroundImage:
      'linear-gradient(170deg, #2C2C32 0%, #212126 55%, #18181C 100%)',
  },
});
