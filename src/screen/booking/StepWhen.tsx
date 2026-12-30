/**
 * Step 2 "When and who": pickup date and time in business time (general.timezone),
 * the return for a round trip, the hours for an hourly trip. Each value is
 * an input row that opens its picker in a bottom sheet (BookingScreen).
 * Passengers and luggage are below; Next asks for prices.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, Stepper } from '../ui';
import { clockOf, clockText, cityOf, longDate, shortDate } from './dateTime';
import DateTimeFields from './DateTimeFields';
import WhoFields from './WhoFields';
import {
  Draft,
  StepError,
  StepFooter,
  StepLayout,
  styles as shared,
  UpdateDraft,
} from './shared';

export type DateField = 'pickupAt' | 'returnAt';

/** The earliest pickup is this many hours from now (asked by the business). */
export const MIN_PICKUP_NOTICE_HOURS = 6;

/** Now + MIN_PICKUP_NOTICE_HOURS, as an ISO string. */
export const earliestPickup = () =>
  new Date(Date.now() + MIN_PICKUP_NOTICE_HOURS * 3600000).toISOString();

const NOTICE_TEXT = `Pickup must be at least ${MIN_PICKUP_NOTICE_HOURS} hours from now.`;

/** The return is at least one 5-minute step after the pickup. */
const RETURN_GAP_MS = 5 * 60000;

/** Earliest time that can be chosen for a field. */
export const minimumFor = (field: DateField, draft: Draft): string => {
  const earliest = earliestPickup();
  if (field === 'returnAt' && draft.pickupAt) {
    const afterPickup = new Date(
      new Date(draft.pickupAt).getTime() + RETURN_GAP_MS,
    ).toISOString();
    return afterPickup > earliest ? afterPickup : earliest;
  }
  return earliest;
};

/** Pickup, stops and drop-off are not all in one country. */
export const isCrossBorder = (draft: Draft) => {
  const places =
    draft.tripType === 'hourly'
      ? [draft.pickup]
      : [draft.pickup, ...draft.stops, draft.dropoff];
  const countries = new Set(
    places
      .map(place => place?.country?.trim().toUpperCase())
      .filter((country): country is string => Boolean(country)),
  );
  return countries.size > 1;
};

/**
 * Soft notes under the fields: shown, never enforced (the API decides).
 * minNoticeMinutes = booking.min_notice_minutes; crossBorderHours =
 * booking.cross_border_min_notice_hours (null when app-config has none).
 */
export const whenNotes = (
  draft: Draft,
  minNoticeMinutes: number,
  crossBorderHours: number | null,
  now = Date.now(),
): string[] => {
  if (!draft.pickupAt) {
    return [];
  }
  const pickup = new Date(draft.pickupAt).getTime();
  const notes: string[] = [];
  if (minNoticeMinutes > 0 && pickup < now + minNoticeMinutes * 60000) {
    notes.push('Short notice: the office will confirm this trip.');
  }
  if (
    crossBorderHours !== null &&
    crossBorderHours > 0 &&
    isCrossBorder(draft) &&
    pickup < now + crossBorderHours * 3600000
  ) {
    notes.push(
      `Cross-border trips need ${crossBorderHours} hours' notice: the office will confirm.`,
    );
  }
  return notes;
};

type StepWhenProps = {
  draft: Draft;
  update: UpdateDraft;
  timezone: string;
  hourlyMinimumHours: number;
  /** Day shown in each Date field (chosen before its time), or null. */
  days: Record<DateField, number | null>;
  /** 12 h or 24 h, from the phone. */
  h24: boolean;
  notes: string[];
  error: string;
  isQuoting: boolean;
  onOpen: (kind: 'date' | 'time', field: DateField) => void;
  onNext: () => void;
};

/** Checked again when Next is pressed: time keeps moving. */
export const whenProblem = (draft: Draft): string | null => {
  if (!draft.pickupAt) {
    return 'Choose your pickup date and time.';
  }
  if (
    new Date(draft.pickupAt).getTime() < new Date(earliestPickup()).getTime()
  ) {
    return `${NOTICE_TEXT} Choose a later time.`;
  }
  if (draft.tripType === 'round_trip') {
    if (!draft.returnAt) {
      return 'Choose your return date and time.';
    }
    if (draft.returnAt <= draft.pickupAt) {
      return 'Your return must be after your pickup.';
    }
  }
  return null;
};

const StepWhen = ({
  draft,
  update,
  timezone,
  hourlyMinimumHours,
  days,
  h24,
  notes,
  error,
  isQuoting,
  onOpen,
  onNext,
}: StepWhenProps) => {
  const ready =
    Boolean(draft.pickupAt) &&
    (draft.tripType !== 'round_trip' || Boolean(draft.returnAt));
  const city = cityOf(timezone);

  const block = (field: DateField, name: string) => {
    const day = days[field];
    const value = draft[field];
    return (
      <View style={styles.block}>
        <Text style={styles.blockTitle}>{name}</Text>
        <DateTimeFields
          texts={{
            name,
            date: day !== null ? shortDate(day) : null,
            dateLong: day !== null ? longDate(day) : null,
            time: value ? clockText(clockOf(value, timezone), h24) : null,
          }}
          onOpenDate={() => onOpen('date', field)}
          onOpenTime={() => onOpen('time', field)}
        />
        <Text style={styles.zone}>
          {name} in {city} time
        </Text>
      </View>
    );
  };

  return (
    <StepLayout
      footer={
        <StepFooter
          label="See prices"
          onPress={onNext}
          disabled={!ready}
          loading={isQuoting}
        />
      }
    >
      {block('pickupAt', 'Pickup')}
      {draft.tripType === 'round_trip' ? block('returnAt', 'Return') : null}
      {draft.tripType === 'hourly' ? (
        <View style={[shared.card, styles.hours]}>
          <Stepper
            label="Hours"
            hint={`Minimum ${hourlyMinimumHours} hours`}
            value={draft.hours}
            min={hourlyMinimumHours}
            max={24}
            onChange={hours => update({ hours })}
          />
        </View>
      ) : null}
      {notes.map(note => (
        <View key={note} style={styles.note}>
          <Text style={styles.noteText}>{note}</Text>
        </View>
      ))}
      <Text style={shared.hint}>{NOTICE_TEXT}</Text>
      <WhoFields draft={draft} update={update} />
      <StepError message={error} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  block: { marginBottom: 20 },
  blockTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 10,
  },
  zone: { fontSize: 13, color: COLORS.muted, marginTop: 8 },
  hours: { marginBottom: 12 },
  note: {
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  noteText: { fontSize: 13.5, lineHeight: 19, color: COLORS.ink },
});

export default StepWhen;
