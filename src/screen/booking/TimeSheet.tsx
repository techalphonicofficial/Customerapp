/**
 * "Pickup time" / "Return time": compact scroll wheels for hours and
 * minutes (5-minute steps), 12 h with AM/PM or 24 h from the phone's
 * setting. Times before the minimum are greyed and cannot be chosen: a
 * wheel stopped on one moves on to the first time that can be.
 */
import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { COLORS } from '../ui';
import {
  Clock,
  firstAllowedFrom,
  isTimeAllowed,
  Limits,
  MINUTE_STEP,
} from './dateTime';
import SheetFrame from './SheetFrame';

/** Wheel rows: the middle one is the chosen value. */
const ROW_HEIGHT = 44;
const VISIBLE_ROWS = 3;
const WHEEL_HEIGHT = ROW_HEIGHT * VISIBLE_ROWS;
const WHEEL_WIDTH = 72;
const EDGE = (ROW_HEIGHT * (VISIBLE_ROWS - 1)) / 2;
/** Numbers may grow with the phone's text size, but stay inside a row. */
const MAX_SCALE = 1.3;

type WheelItem = { label: string; disabled: boolean };

/**
 * A column that scrolls and snaps row by row; the row in the middle band
 * is chosen. Tapping a row scrolls it to the middle. When the chosen row
 * changes from outside (a greyed time was skipped) the wheel follows.
 */
const Wheel = ({
  items,
  index,
  name,
  onChange,
}: {
  items: WheelItem[];
  index: number;
  /** For screen readers: "Hour", "Minutes" … */
  name: string;
  onChange: (index: number) => void;
}) => {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  const dragging = useRef(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastY = useRef(index * ROW_HEIGHT);
  // The row in the middle while the finger moves, so it lights up at once.
  const [live, setLive] = useState(index);

  const rowAt = (y: number) =>
    Math.min(items.length - 1, Math.max(0, Math.round(y / ROW_HEIGHT)));

  // Follow the chosen row when it is changed from outside.
  useEffect(() => {
    if (!placed.current || dragging.current) {
      return;
    }
    if (rowAt(lastY.current) !== index) {
      ref.current?.scrollTo({ y: index * ROW_HEIGHT, animated: true });
    }
    setLive(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(
    () => () => {
      if (settleTimer.current) {
        clearTimeout(settleTimer.current);
      }
    },
    [],
  );

  const settleAt = (y: number) => {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
    dragging.current = false;
    const row = rowAt(y);
    setLive(row);
    onChange(row);
    if (row === index) {
      // Not moved to another value: put it back in the middle exactly.
      ref.current?.scrollTo({ y: row * ROW_HEIGHT, animated: true });
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    lastY.current = e.nativeEvent.contentOffset.y;
    setLive(rowAt(lastY.current));
  };

  const handleEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    lastY.current = e.nativeEvent.contentOffset.y;
    const speed = Math.abs(e.nativeEvent.velocity?.y ?? 0);
    if (speed < 0.05) {
      settleAt(lastY.current);
      return;
    }
    // A flick: wait for the momentum to end (or settle if none comes).
    settleTimer.current = setTimeout(() => settleAt(lastY.current), 500);
  };

  const select = (row: number) => {
    if (items[row]?.disabled) {
      return;
    }
    ref.current?.scrollTo({ y: row * ROW_HEIGHT, animated: true });
    lastY.current = row * ROW_HEIGHT;
    setLive(row);
    onChange(row);
  };

  return (
    <ScrollView
      ref={ref}
      style={styles.wheel}
      contentContainerStyle={styles.wheelContent}
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW_HEIGHT}
      decelerationRate="fast"
      nestedScrollEnabled
      scrollEventThrottle={16}
      onScroll={handleScroll}
      onScrollBeginDrag={() => {
        dragging.current = true;
      }}
      onScrollEndDrag={handleEndDrag}
      onMomentumScrollBegin={() => {
        if (settleTimer.current) {
          clearTimeout(settleTimer.current);
          settleTimer.current = null;
        }
      }}
      onMomentumScrollEnd={e => settleAt(e.nativeEvent.contentOffset.y)}
      // Start on the chosen value.
      onLayout={() => {
        if (!placed.current) {
          placed.current = true;
          ref.current?.scrollTo({ y: index * ROW_HEIGHT, animated: false });
        }
      }}
      accessibilityLabel={`${name}, ${items[live]?.label ?? ''}`}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => {
        const by = e.nativeEvent.actionName === 'increment' ? 1 : -1;
        let next = live + by;
        while (next >= 0 && next < items.length && items[next].disabled) {
          next += by;
        }
        if (next >= 0 && next < items.length) {
          select(next);
        }
      }}
    >
      {items.map((item, row) => {
        const distance = Math.abs(row - live);
        return (
          <Pressable
            key={item.label}
            style={styles.wheelRow}
            onPress={() => select(row)}
            disabled={item.disabled}
            importantForAccessibility="no"
          >
            <Text
              style={[
                styles.wheelItem,
                distance === 0 && styles.wheelItemChosen,
                distance > 1 && styles.wheelItemFar,
                item.disabled && styles.wheelItemOff,
              ]}
              maxFontSizeMultiplier={MAX_SCALE}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const pad = (n: number) => String(n).padStart(2, '0');
const MINUTES = Array.from(
  { length: 60 / MINUTE_STEP },
  (_, i) => i * MINUTE_STEP,
);

type TimeSheetProps = {
  title: string;
  subtitle: string;
  message?: string;
  /** The chosen day (UTC midnight). */
  day: number;
  /** Time already chosen, or where the wheels start. */
  initial: Clock;
  limits: Limits;
  h24: boolean;
  onDone: (clock: Clock) => void;
  onCancel: () => void;
};

const TimeSheet = ({
  title,
  subtitle,
  message,
  day,
  initial,
  limits,
  h24,
  onDone,
  onCancel,
}: TimeSheetProps) => {
  const fit = (clock: Clock): Clock =>
    isTimeAllowed(day, clock, limits)
      ? clock
      : firstAllowedFrom(day, clock, limits) ??
        firstAllowedFrom(day, { hour: 0, minute: 0 }, limits) ??
        clock;
  const [time, setTime] = useState<Clock>(() =>
    fit({
      hour: initial.hour,
      minute: Math.min(
        60 - MINUTE_STEP,
        Math.round(initial.minute / MINUTE_STEP) * MINUTE_STEP,
      ),
    }),
  );
  const choose = (clock: Clock) => setTime(fit(clock));

  const pm = time.hour >= 12;
  const hourOff = (hour: number) =>
    !isTimeAllowed(day, { hour, minute: 60 - MINUTE_STEP }, limits);

  const hourItems: WheelItem[] = h24
    ? Array.from({ length: 24 }, (_, h) => ({
        label: pad(h),
        disabled: hourOff(h),
      }))
    : // 12, 1, 2 … 11: row r is hour r (AM) or r + 12 (PM).
      Array.from({ length: 12 }, (_, r) => ({
        label: String(r || 12),
        disabled: hourOff(r + (pm ? 12 : 0)),
      }));
  const minuteItems: WheelItem[] = MINUTES.map(minute => ({
    label: pad(minute),
    disabled: !isTimeAllowed(day, { hour: time.hour, minute }, limits),
  }));
  const periodItems: WheelItem[] = [
    { label: 'AM', disabled: hourOff(11) },
    { label: 'PM', disabled: hourOff(23) },
  ];

  return (
    <SheetFrame
      title={title}
      subtitle={subtitle}
      message={message}
      doneDisabled={!isTimeAllowed(day, time, limits)}
      onDone={() => onDone(time)}
      onCancel={onCancel}
    >
      <View style={styles.timeRow}>
        {/* The band behind the middle row: what is in it is chosen. */}
        <View style={styles.band} pointerEvents="none" />
        <Wheel
          items={hourItems}
          index={h24 ? time.hour : time.hour % 12}
          name="Hour"
          onChange={row =>
            choose({ ...time, hour: h24 ? row : row + (pm ? 12 : 0) })
          }
        />
        <Text style={styles.colon} maxFontSizeMultiplier={MAX_SCALE}>
          :
        </Text>
        <Wheel
          items={minuteItems}
          index={time.minute / MINUTE_STEP}
          name="Minutes"
          onChange={row => choose({ ...time, minute: MINUTES[row] })}
        />
        {h24 ? null : (
          <Wheel
            items={periodItems}
            index={pm ? 1 : 0}
            name="AM or PM"
            onChange={row =>
              choose({ ...time, hour: (time.hour % 12) + (row ? 12 : 0) })
            }
          />
        )}
      </View>
    </SheetFrame>
  );
};

const styles = StyleSheet.create({
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    height: WHEEL_HEIGHT,
    paddingHorizontal: 12,
    marginVertical: 8,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: EDGE,
    height: ROW_HEIGHT,
    borderRadius: 12,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  wheel: { width: WHEEL_WIDTH, height: WHEEL_HEIGHT },
  wheelContent: { paddingVertical: EDGE },
  wheelRow: {
    height: ROW_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wheelItem: {
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '500',
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  wheelItemChosen: { fontSize: 22, fontWeight: '800', color: COLORS.ink },
  wheelItemFar: { opacity: 0.45 },
  wheelItemOff: {
    color: COLORS.placeholder,
    opacity: 0.35,
    fontWeight: '400',
  },
  colon: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    paddingHorizontal: 2,
  },
});

export default TimeSheet;
