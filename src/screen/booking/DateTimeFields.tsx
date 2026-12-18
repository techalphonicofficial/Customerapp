/**
 * Two input rows, Date and Time, side by side (stacked under 360 wide).
 * Tapping one opens its bottom sheet; nothing is picked inline.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { COLORS } from '../ui';

/** Narrower than this, the two fields go under each other. */
const STACK_BELOW = 360;
const MAX_SCALE = 1.3;

/** A small calendar, drawn with views (no icon package). */
const CalendarIcon = () => (
  <View style={icon.calendar}>
    <View style={icon.calendarTop} />
    <View style={[icon.ring, icon.ringLeft]} />
    <View style={[icon.ring, icon.ringRight]} />
  </View>
);

/** A small clock at about ten past ten. */
const ClockIcon = () => (
  <View style={icon.clock}>
    <View style={icon.hourHand} />
    <View style={icon.minuteHand} />
  </View>
);

const InputRow = ({
  label,
  value,
  placeholder,
  accessibilityLabel,
  kind,
  onPress,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  accessibilityLabel: string;
  kind: 'date' | 'time';
  onPress: () => void;
}) => (
  <View style={styles.field}>
    <Text style={styles.label} maxFontSizeMultiplier={MAX_SCALE}>
      {label}
    </Text>
    <Pressable
      style={({ pressed }) => [styles.input, pressed && styles.inputPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={`Opens the ${kind} picker`}
    >
      <Text
        style={[styles.value, !value && styles.placeholder]}
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_SCALE}
      >
        {value ?? placeholder}
      </Text>
      {kind === 'date' ? <CalendarIcon /> : <ClockIcon />}
    </Pressable>
  </View>
);

export type FieldTexts = {
  /** "Pickup" / "Return": the start of the screen-reader labels. */
  name: string;
  date: string | null;
  /** "Thursday 18 December 2026" */
  dateLong: string | null;
  time: string | null;
};

const DateTimeFields = ({
  texts,
  onOpenDate,
  onOpenTime,
}: {
  texts: FieldTexts;
  onOpenDate: () => void;
  onOpenTime: () => void;
}) => {
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.row, width < STACK_BELOW && styles.stacked]}>
      <InputRow
        label="Date"
        kind="date"
        value={texts.date}
        placeholder="Choose date"
        accessibilityLabel={`${texts.name} date, ${
          texts.dateLong ?? 'not chosen'
        }`}
        onPress={onOpenDate}
      />
      <InputRow
        label="Time"
        kind="time"
        value={texts.time}
        placeholder="Choose time"
        accessibilityLabel={`${texts.name} time, ${texts.time ?? 'not chosen'}`}
        onPress={onOpenTime}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  field: { flex: 1 },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E4EC',
    backgroundColor: '#FDFCF9',
    paddingHorizontal: 14,
  },
  inputPressed: { backgroundColor: COLORS.fill },
  value: { flex: 1, fontSize: 15, fontWeight: '600', color: COLORS.ink },
  placeholder: { fontWeight: '400', color: COLORS.placeholder },
});

const ICON = COLORS.brandDark;
const icon = StyleSheet.create({
  calendar: {
    width: 18,
    height: 17,
    marginTop: 2,
    borderWidth: 1.5,
    borderColor: ICON,
    borderRadius: 3,
  },
  calendarTop: { height: 4, backgroundColor: ICON },
  ring: {
    position: 'absolute',
    top: -4,
    width: 2,
    height: 5,
    borderRadius: 1,
    backgroundColor: ICON,
  },
  ringLeft: { left: 3 },
  ringRight: { right: 3 },
  clock: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: ICON,
  },
  hourHand: {
    position: 'absolute',
    left: 6.75,
    top: 3,
    width: 1.5,
    height: 5.5,
    backgroundColor: ICON,
  },
  minuteHand: {
    position: 'absolute',
    left: 7.5,
    top: 6.75,
    width: 4.5,
    height: 1.5,
    backgroundColor: ICON,
  },
});

export default DateTimeFields;
