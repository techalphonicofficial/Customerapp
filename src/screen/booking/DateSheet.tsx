/**
 * "Pickup date" / "Return date": a month calendar in the business time zone.
 * Days before the minimum (or with no time left) and after
 * booking.max_advance_days are greyed and cannot be chosen.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../ui';
import {
  DAY_MS,
  dayOfInstant,
  isDayAllowed,
  Limits,
  longDate,
  monthTitle,
} from './dateTime';
import SheetFrame from './SheetFrame';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
/** Numbers may grow with the phone's text size, but stay inside the cells. */
const MAX_SCALE = 1.3;

type DateSheetProps = {
  title: string;
  subtitle: string;
  /** Chosen day (UTC midnight) or null. */
  value: number | null;
  limits: Limits;
  timeZone: string;
  onDone: (day: number) => void;
  onCancel: () => void;
};

const DateSheet = ({
  title,
  subtitle,
  value,
  limits,
  timeZone,
  onDone,
  onCancel,
}: DateSheetProps) => {
  const today = dayOfInstant(new Date(), timeZone);
  const [selected, setSelected] = useState<number | null>(
    value !== null && isDayAllowed(value, limits) ? value : null,
  );
  const [month, setMonth] = useState(() => {
    const d = new Date(selected ?? value ?? limits.firstDay);
    return { year: d.getUTCFullYear(), index: d.getUTCMonth() };
  });

  const firstOfMonth = Date.UTC(month.year, month.index, 1);
  const startWeekday = new Date(firstOfMonth).getUTCDay();
  const daysInMonth = new Date(
    Date.UTC(month.year, month.index + 1, 0),
  ).getUTCDate();
  // Always six weeks, so the buttons do not jump between months.
  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = i - startWeekday + 1;
    return date >= 1 && date <= daysInMonth
      ? firstOfMonth + (date - 1) * DAY_MS
      : null;
  });
  const weeks = Array.from({ length: 6 }, (_, w) =>
    cells.slice(w * 7, w * 7 + 7),
  );

  const canGoBack = firstOfMonth > limits.firstDay;
  const canGoForward =
    Date.UTC(month.year, month.index + 1, 1) <= limits.lastDay;
  const moveMonth = (by: number) => {
    const next = new Date(Date.UTC(month.year, month.index + by, 1));
    setMonth({ year: next.getUTCFullYear(), index: next.getUTCMonth() });
  };

  const arrow = (symbol: string, label: string, by: number, on: boolean) => (
    <Pressable
      style={[styles.arrow, !on && styles.arrowOff]}
      onPress={() => moveMonth(by)}
      disabled={!on}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !on }}
    >
      <Text style={styles.arrowText} maxFontSizeMultiplier={MAX_SCALE}>
        {symbol}
      </Text>
    </Pressable>
  );

  return (
    <SheetFrame
      title={title}
      subtitle={subtitle}
      doneDisabled={selected === null}
      onDone={() => selected !== null && onDone(selected)}
      onCancel={onCancel}
    >
      <View style={styles.monthRow}>
        {arrow('‹', 'Previous month', -1, canGoBack)}
        <Text
          style={styles.monthTitle}
          maxFontSizeMultiplier={MAX_SCALE}
          accessibilityRole="header"
        >
          {monthTitle(month.year, month.index)}
        </Text>
        {arrow('›', 'Next month', 1, canGoForward)}
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map(name => (
          <Text
            key={name}
            style={styles.weekday}
            maxFontSizeMultiplier={MAX_SCALE}
            importantForAccessibility="no"
          >
            {name}
          </Text>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((cell, d) => {
            if (cell === null) {
              return <View key={d} style={styles.cell} />;
            }
            const enabled = isDayAllowed(cell, limits);
            const isSelected = cell === selected;
            const isToday = cell === today;
            return (
              <Pressable
                key={d}
                style={styles.cell}
                onPress={() => setSelected(cell)}
                disabled={!enabled}
                accessibilityRole="button"
                accessibilityLabel={`${longDate(cell)}${
                  isToday ? ', today' : ''
                }`}
                accessibilityState={{
                  selected: isSelected,
                  disabled: !enabled,
                }}
              >
                <View
                  style={[
                    styles.day,
                    isToday && styles.today,
                    isSelected && styles.daySelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      !enabled && styles.dayTextOff,
                      isToday && enabled && styles.dayTextToday,
                      isSelected && styles.dayTextSelected,
                    ]}
                    maxFontSizeMultiplier={MAX_SCALE}
                  >
                    {new Date(cell).getUTCDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </SheetFrame>
  );
};

const styles = StyleSheet.create({
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 6,
  },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrowOff: { opacity: 0.35 },
  arrowText: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '600',
    color: COLORS.ink,
  },
  monthTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  week: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.muted,
    paddingVertical: 4,
  },
  cell: {
    flex: 1,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  today: { borderWidth: 1.5, borderColor: COLORS.gold },
  daySelected: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  dayText: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  dayTextOff: { color: COLORS.placeholder, opacity: 0.55, fontWeight: '400' },
  dayTextToday: { color: COLORS.brandDark, fontWeight: '800' },
  dayTextSelected: { color: '#FFFFFF', opacity: 1 },
});

export default DateSheet;
