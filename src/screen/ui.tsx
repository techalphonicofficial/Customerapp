// Shared look, motion and small building blocks for all screens.
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Recede, Sheen, SOFT_LANDING, SoftHeader, useLoop } from './motion';

export const COLORS = {
  ink: '#17171A',
  brand: '#1C1C21',
  brandDark: '#87632C',
  brandTint: '#F6EFE2',
  brandBorder: '#E6D3AE',
  /** Small accents only; never behind white text. */
  gold: '#C9A46A',
  /** Gold text on the green page headers. */
  goldLight: '#EDCD82',
  page: '#FBFAF7',
  card: '#FFFFFF',
  line: '#E9E3D8',
  fill: '#F2EFE9',
  text: '#34322E',
  muted: '#6B665D',
  placeholder: '#99938A',
  error: '#B71C1C',
  errorTint: '#FFF2F2',
  success: '#15803D',
};

/**
 * How far content at the bottom of the screen must move up so the keyboard
 * does not cover it. Keep the usual safe-area padding and add this as
 * marginBottom. Both apps draw edge-to-edge, so Android no longer resizes the
 * window for the keyboard: it has to be done here on both platforms.
 */
export const useKeyboardSpace = () => {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      e => setHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (height <= 0) {
    return 0;
  }
  // iOS: the keyboard height includes the home bar area the padding already
  // keeps. Android: it is measured above the navigation bar, as is the padding.
  return Platform.OS === 'ios' ? Math.max(0, height - insets.bottom) : height;
};

/** Android back button, while `enabled`. The most recently enabled one wins. */
export const useBackHandler = (enabled: boolean, onBack: () => void) => {
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  });
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, [enabled]);
};

type OverlayProps = {
  visible: boolean;
  children: ReactNode;
  /** Leave out when the page handles the Android back button itself. */
  onBack?: () => void;
};

/** Keeps the last content on screen until the closing animation is over. */
const useOverlay = (visible: boolean, children: ReactNode) => {
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;
  const lastChildren = useRef(children);

  if (visible && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (visible) {
      lastChildren.current = children;
    }
  });

  useEffect(() => {
    const animation = visible
      ? Animated.spring(progress, {
          toValue: 1,
          damping: 30,
          stiffness: 250,
          mass: 0.95,
          overshootClamping: true,
          useNativeDriver: true,
        })
      : Animated.timing(progress, {
          toValue: 0,
          duration: 280,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
      }
    });
  }, [progress, visible]);

  return {
    mounted: mounted || visible,
    progress,
    content: visible ? children : lastChildren.current,
  };
};

/** A full page that slides in over the current one. */
export const PageTransition = ({
  visible,
  children,
  onBack,
  from = 'right',
  covered = false,
}: OverlayProps & {
  from?: 'right' | 'bottom';
  /** Another page is open on top of this one. */
  covered?: boolean;
}) => {
  const { width, height } = useWindowDimensions();
  const { mounted, progress, content } = useOverlay(visible, children);
  useBackHandler(visible && Boolean(onBack), () => onBack?.());

  if (!mounted) {
    return null;
  }

  const offset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [from === 'right' ? width : height, 0],
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <Animated.View style={[styles.backdrop, { opacity: progress }]} />
      <Animated.View
        style={[
          styles.page,
          {
            transform: [
              from === 'right'
                ? { translateX: offset }
                : { translateY: offset },
            ],
          },
        ]}
      >
        <Recede active={covered} style={styles.pageBody}>
          {content}
        </Recede>
      </Animated.View>
    </View>
  );
};

/** A panel that rises from the bottom; tapping outside closes it. */
export const BottomSheet = ({
  visible,
  children,
  onBack,
  scroll = false,
}: OverlayProps & {
  onBack: () => void;
  /**
   * Content that can be taller than a small or landscape phone scrolls.
   * Leave out when the content scrolls itself.
   */
  scroll?: boolean;
}) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { mounted, progress, content } = useOverlay(visible, children);
  useBackHandler(visible, onBack);

  if (!mounted) {
    return null;
  }

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.sheetRoot]}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <Animated.View style={[styles.backdrop, { opacity: progress }]}>
        <Pressable
          style={styles.flex}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            // As tall as its content, never under the status bar.
            maxHeight: height - insets.top - 12,
            paddingBottom: Math.max(insets.bottom, 16) + 12,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [640, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.sheetHandle} />
        {scroll ? (
          <ScrollView
            style={styles.sheetScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </Animated.View>
    </View>
  );
};

/** Content that fades and glides into place when it first appears. */
export const EnterView = ({
  children,
  style,
  delay = 0,
  fromX = 0,
  fromY = 0,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
  fromX?: number;
  fromY?: number;
}) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 560,
      delay,
      easing: SOFT_LANDING,
      useNativeDriver: true,
    }).start();
  }, [delay, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [fromX, 0],
              }),
            },
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [fromY, 0],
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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A card or button that shrinks a little while it is pressed. */
export const PressScale = ({
  children,
  style,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const springTo = (toValue: number) =>
    Animated.spring(scale, {
      toValue,
      speed: 40,
      bounciness: 5,
      useNativeDriver: true,
    }).start();

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={() => springTo(0.97)}
      onPressOut={() => springTo(1)}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
};

/** Grey block with a light passing over it while real content loads. */
export const Skeleton = ({ style }: { style?: StyleProp<ViewStyle> }) => {
  const sweep = useLoop(1200, false, 150);
  return (
    <View style={[styles.skeleton, style]}>
      <Animated.View
        style={[
          styles.shimmer,
          {
            transform: [
              {
                translateX: sweep.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-160, 440],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
};

export const BackIcon = ({ color = COLORS.ink }: { color?: string }) => (
  <View style={styles.backIcon}>
    <View style={[styles.backHead, { borderColor: color }]} />
    <View style={[styles.backShaft, { backgroundColor: color }]} />
  </View>
);

export const PageHeader = ({
  title,
  eyebrow,
  onBack,
  action,
}: {
  title: string;
  eyebrow?: string;
  /** Without it (a tab screen) there is no back button. */
  onBack?: () => void;
  /** Sits on the right, in place of the empty spacer. */
  action?: ReactNode;
}) => {
  return (
    <SoftHeader style={styles.header}>
      {onBack ? (
        <TouchableOpacity
          style={styles.headerButton}
          onPress={onBack}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <BackIcon />
        </TouchableOpacity>
      ) : (
        <View style={styles.headerSpacer} />
      )}
      <View style={styles.headerTitles}>
        {eyebrow ? (
          <Text style={styles.eyebrow} numberOfLines={1}>
            {eyebrow.toUpperCase()}
          </Text>
        ) : null}
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {action ?? <View style={styles.headerSpacer} />}
    </SoftHeader>
  );
};

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'text'
  | 'danger'
  | 'dark';
/** Label colour of text and secondary buttons (and the secondary border). */
export type ButtonTone = 'default' | 'danger' | 'muted';
export type ButtonSize = 'md' | 'sm';

/** Labels may grow with the phone's text size, but only this much. */
export const BUTTON_MAX_FONT_SCALE = 1.3;
/** Content and buttons on tablets / wide screens stay in a column this wide. */
export const MAX_CONTENT_WIDTH = 480;

/**
 * The one button of the app. md (48) = the main action of a screen,
 * sm (36) = inside cards, lists and chips. Never bigger than 48, never a
 * share of the screen size. A small button keeps a 44 x 44 touch area.
 * Loading: a spinner replaces the label, same size, no double taps.
 */
export const Button = ({
  label,
  onPress,
  variant = 'primary',
  tone = 'default',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  fullWidth = false,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Only for text and secondary: danger = red, muted = grey. */
  tone?: ButtonTone;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** 18-20 high, drawn before the label. */
  icon?: ReactNode;
  /** Only the one main action at the bottom of a screen. */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) => {
  const isOff = disabled || loading;
  const toned = variant === 'text' || variant === 'secondary';
  const textColor =
    variant === 'primary'
      ? '#1B1309'
      : variant === 'danger' || variant === 'dark'
      ? '#FFFFFF'
      : toned && tone === 'danger'
      ? COLORS.error
      : toned && tone === 'muted'
      ? COLORS.muted
      : COLORS.brandDark;
  return (
    <PressScale
      style={[
        styles.button,
        size === 'sm' ? styles.buttonSm : styles.buttonMd,
        variant === 'primary' && styles.primaryFill,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'text' && styles.buttonTextOnly,
        variant === 'danger' && styles.primaryDanger,
        variant === 'dark' && styles.buttonDark,
        variant === 'secondary' &&
          tone === 'danger' &&
          styles.buttonSecondaryDanger,
        fullWidth ? styles.buttonFull : styles.buttonFit,
        disabled && styles.primaryDisabled,
        style,
      ]}
      onPress={onPress}
      disabled={isOff}
      hitSlop={size === 'sm' ? SMALL_HIT_SLOP : undefined}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isOff, busy: loading }}
    >
      {variant === 'primary' && !isOff ? <Sheen /> : null}
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <View style={styles.buttonIcon}>{icon}</View> : null}
          <Text
            style={[
              styles.buttonText,
              size === 'sm' && styles.buttonTextSm,
              { color: textColor },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            maxFontSizeMultiplier={BUTTON_MAX_FONT_SCALE}
          >
            {label}
          </Text>
        </View>
      )}
    </PressScale>
  );
};

/** 36 + 4 + 4 = 44: the smallest touch area. */
const SMALL_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

/** Two choices side by side (Decline + Accept, Cancel + Save): half each. */
export const ButtonRow = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <View style={[styles.buttonRow, style]}>
    {React.Children.map(children, child =>
      child ? <View style={styles.buttonRowItem}>{child}</View> : null,
    )}
  </View>
);

/** On screens wider than 600 the content sits in a centred 480 column. */
export const CenteredColumn = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) => <View style={[styles.centeredColumn, style]}>{children}</View>;

/**
 * The older name: now the shared Button (md). Gold / plain = primary,
 * danger = red with white text. Full width, as it was used.
 */
export const PrimaryButton = ({
  label,
  onPress,
  loading = false,
  disabled = false,
  tone = 'plain',
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Gold marks the one main action of a page, danger a cancellation. */
  tone?: 'plain' | 'gold' | 'danger';
  style?: StyleProp<ViewStyle>;
}) => (
  <Button
    label={label}
    onPress={onPress}
    loading={loading}
    disabled={disabled}
    variant={tone === 'danger' ? 'danger' : 'primary'}
    fullWidth
    style={style}
  />
);

export const Chip = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <PressScale
    style={[styles.chip, selected && styles.chipSelected]}
    onPress={onPress}
    hitSlop={2}
    accessibilityState={{ selected }}
  >
    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
      {label}
    </Text>
  </PressScale>
);

export const Stepper = ({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) => {
  const button = (symbol: string, next: number, name: string) => {
    const disabled = next < min || next > max;
    return (
      <TouchableOpacity
        style={[styles.stepButton, disabled && styles.stepButtonDisabled]}
        onPress={() => onChange(next)}
        disabled={disabled}
        activeOpacity={0.7}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label}`}
      >
        <Text style={styles.stepSymbol}>{symbol}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View style={styles.stepRow}>
      <View style={styles.flex}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      {button('−', value - 1, 'Fewer')}
      <Text style={styles.stepValue}>{value}</Text>
      {button('+', value + 1, 'More')}
    </View>
  );
};

export const ErrorCard = ({
  message,
  actionLabel = 'Retry',
  onAction,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) => (
  <View style={styles.errorCard} accessibilityLiveRegion="polite">
    <Text style={styles.errorText}>{message}</Text>
    {onAction ? (
      <Button
        label={actionLabel}
        onPress={onAction}
        variant="secondary"
        tone="danger"
        size="sm"
      />
    ) : null}
  </View>
);

/** Keeps page content from showing behind the phone's own navigation buttons. */
export const NavigationBarCover = () => {
  const { bottom } = useSafeAreaInsets();
  // Gesture phones only have a thin line down there; nothing needs hiding.
  if (bottom < 40) {
    return null;
  }
  return (
    <View
      style={[styles.navigationBarCover, { height: bottom }]}
      pointerEvents="none"
    />
  );
};

/** Keeps scrolled content from showing behind the clock and battery. */
export const StatusBarCover = () => {
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={[styles.statusBarCover, { height: top }]}
      pointerEvents="none"
    />
  );
};

const THUMB = 52;

/** Slide-to-confirm: harder to trigger by accident than a button. */
export const SlideToConfirm = ({
  label,
  loading,
  disabled,
  onConfirm,
}: {
  label: string;
  loading: boolean;
  disabled: boolean;
  onConfirm: () => void;
}) => {
  const x = useRef(new Animated.Value(0)).current;
  const nudge = useLoop(700, true);
  const live = useRef({ max: 0, disabled, loading, onConfirm });
  useEffect(() => {
    Object.assign(live.current, { disabled, loading, onConfirm });
  });

  useEffect(() => {
    if (!loading) {
      Animated.spring(x, {
        toValue: 0,
        bounciness: 4,
        useNativeDriver: true,
      }).start();
    }
  }, [loading, x]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () =>
        !live.current.disabled && !live.current.loading,
      onMoveShouldSetPanResponder: () =>
        !live.current.disabled && !live.current.loading,
      // The page scrolls; do not give the drag away to the ScrollView.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) =>
        x.setValue(Math.min(Math.max(0, g.dx), live.current.max)),
      onPanResponderRelease: (_, g) => {
        const done = g.dx >= live.current.max * 0.85;
        Animated.spring(x, {
          toValue: done ? live.current.max : 0,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
        if (done) {
          live.current.onConfirm();
        }
      },
    }),
  ).current;

  return (
    <View
      style={[styles.slider, disabled && styles.primaryDisabled]}
      onLayout={event => {
        live.current.max = event.nativeEvent.layout.width - THUMB - 8;
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: loading }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => {
        if (!disabled && !loading) {
          onConfirm();
        }
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={COLORS.brandDark} />
      ) : (
        <Text style={styles.sliderText}>{label}</Text>
      )}
      <Animated.View
        {...pan.panHandlers}
        style={[styles.thumb, { transform: [{ translateX: x }] }]}
      >
        <Animated.Text
          style={[
            styles.thumbArrow,
            {
              transform: [
                {
                  translateX: nudge.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-3, 4],
                  }),
                },
              ],
            },
          ]}
        >
          »
        </Animated.Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 9, 12, 0.5)',
  },
  page: { flex: 1, backgroundColor: '#ECE7DD' },
  pageBody: { backgroundColor: COLORS.page, overflow: 'hidden' },
  navigationBarCover: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.card,
  },
  statusBarCover: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: COLORS.brand,
  },
  sheetRoot: { justifyContent: 'flex-end' },
  sheet: {
    // Phones: the full width. Wide screens: a centred 480 panel.
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  sheetScroll: { flexGrow: 0 },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D5D9E2',
    marginBottom: 14,
  },
  skeleton: {
    backgroundColor: '#E3E6ED',
    borderRadius: 12,
    overflow: 'hidden',
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 150,
    backgroundImage:
      'linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.75) 50%, rgba(255, 255, 255, 0) 100%)',
  },
  backIcon: { flexDirection: 'row', alignItems: 'center' },
  backHead: {
    width: 9,
    height: 9,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginRight: -8,
  },
  backShaft: { width: 14, height: 2, borderRadius: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingBottom: 18 },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitles: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  headerSpacer: { width: 44 },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.goldLight,
    letterSpacing: 1.4,
    marginBottom: 2,
  },
  headerTitle: { fontSize: 19, fontWeight: '700', color: '#FFFFFF' },
  button: {
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  buttonMd: { height: 48, paddingHorizontal: 20 },
  buttonSm: { height: 36, paddingHorizontal: 14 },
  buttonFull: { alignSelf: 'stretch' },
  buttonFit: { alignSelf: 'flex-start' },
  buttonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: COLORS.brandBorder,
  },
  buttonSecondaryDanger: { borderColor: COLORS.error },
  buttonDark: { backgroundColor: COLORS.brand },
  buttonTextOnly: { paddingHorizontal: 12 },
  buttonInner: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  buttonIcon: { marginRight: 8 },
  buttonText: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  buttonTextSm: { fontSize: 15 },
  buttonRow: { flexDirection: 'row', gap: 12 },
  buttonRowItem: { flex: 1 },
  centeredColumn: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  },
  primaryFill: {
    backgroundColor: COLORS.gold,
    backgroundImage:
      'linear-gradient(180deg, #EDCD82 0%, #D2AB5C 45%, #A9802F 100%)',
  },
  primaryDanger: { backgroundColor: COLORS.error },
  primaryDisabled: { opacity: 0.45 },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipSelected: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  chipText: { fontSize: 13.5, fontWeight: '600', color: COLORS.text },
  chipTextSelected: { color: '#FFFFFF' },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingVertical: 8,
  },
  rowLabel: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  rowHint: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepButtonDisabled: { opacity: 0.35 },
  stepSymbol: {
    fontSize: 19,
    lineHeight: 23,
    fontWeight: '600',
    color: COLORS.ink,
  },
  stepValue: {
    minWidth: 38,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.errorTint,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F5C2C2',
  },
  errorText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: COLORS.error },
  slider: {
    height: THUMB + 8,
    borderRadius: (THUMB + 8) / 2,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sliderText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.3,
  },
  thumb: {
    position: 'absolute',
    left: 4,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbArrow: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
