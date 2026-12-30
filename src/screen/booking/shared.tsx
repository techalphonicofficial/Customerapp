/**
 * Booking in steps (see /docs/customer, section 10): what the customer has
 * chosen so far, how it becomes a quote request, and the small parts every
 * step uses (layout with a footer button, fields, price breakdown).
 */
import React, { ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatMoney } from '../../api';
import type { Price, QuoteOption, QuoteRequest, TripType } from '../../store';
import type { BookingPaymentMethod } from '../../store/bookingTypes';
import type { PickedPlace } from '../PlaceSearchScreen';
import { isDiscountLine } from '../promo';
import {
  COLORS,
  ErrorCard,
  Button,
  CenteredColumn,
  Skeleton,
  useKeyboardSpace,
} from '../ui';

export type StepKey =
  | 'where'
  | 'when'
  | 'vehicle'
  | 'flight'
  | 'extras'
  | 'review';

export const STEP_TITLES: Record<StepKey, string> = {
  where: 'Where to?',
  when: 'When and who?',
  vehicle: 'Choose your vehicle',
  flight: 'Your flight',
  extras: 'Extras',
  review: 'Review & book',
};

export const TRIP_TYPE_TABS: Record<TripType, string> = {
  one_way: 'One way',
  round_trip: 'Round trip',
  hourly: 'By the hour',
};

export const ALL_TRIP_TYPES: TripType[] = ['one_way', 'round_trip', 'hourly'];

export const MAX_STOPS = 5;

export type SeatType = 'infant' | 'toddler' | 'booster';

export const SEATS: { type: SeatType; label: string }[] = [
  { type: 'infant', label: 'Infant seat' },
  { type: 'toddler', label: 'Toddler seat' },
  { type: 'booster', label: 'Booster seat' },
];

/** Tip: a percent button (bps), an amount the customer typed, or none. */
export type Gratuity =
  | { kind: 'bps'; bps: number }
  | { kind: 'custom' }
  | { kind: 'none' };

/** Everything the customer has answered; kept while they go back. */
export type Draft = {
  tripType: TripType;
  /**
   * startAtAirport: the airport chosen under "Which airport?", or
   * SEARCHED_AIRPORT for one that is not in the office's list.
   */
  airportCode: string | null;
  airportDirection: 'from' | 'to';
  pickup: PickedPlace | null;
  dropoff: PickedPlace | null;
  stops: PickedPlace[];
  pickupAt: string | null;
  returnAt: string | null;
  hours: number;
  passengers: number;
  suitcases: number;
  carryOns: number;
  seats: Record<SeatType, number>;
  meetGreet: boolean;
  /**
   * Meet & Greet at an airport the API has no price for: asked in the note,
   * never sent as meetGreet (the API would drop it without a word).
   */
  meetGreetRequest: boolean;
  gratuity: Gratuity;
  /** Custom tip in dollars, as typed ("20" or "12.50"). */
  customTip: string;
  flight: string;
  airline: string;
  returnFlight: string;
  /** Drop-off at an airport: the flight to catch. */
  departureFlight: string;
  departureAirline: string;
  returnAirline: string;
  nameSign: string;
  notes: string;
  /** Signed in and booking for another passenger. */
  forSomeoneElse: boolean;
  contact: { name: string; phone: string; email: string };
  paymentMethod: BookingPaymentMethod | null;
  companyRef: string;
  acceptTerms: boolean;
};

/** airportCode of an airport found with the search. */
export const SEARCHED_AIRPORT = 'search';

export type UpdateDraft = (patch: Partial<Draft>) => void;

export const seatCountOf = (draft: Draft) =>
  draft.seats.infant + draft.seats.toddler + draft.seats.booster;

/** "12.50" → 1250 cents. Only reads what was typed; no price is worked out. */
export const customTipCents = (text: string): number | null => {
  const clean = text.replace(',', '.').trim();
  if (!/^\d{1,5}(\.\d{0,2})?$/.test(clean)) {
    return null;
  }
  return Math.round(Number(clean) * 100);
};

const place = ({ address, lat, lng, country }: PickedPlace) => ({
  address,
  lat,
  lng,
  ...(country ? { country } : {}),
});

/** POST /v1/public/quotes body for the trip and extras so far. */
export const buildQuoteRequest = (
  draft: Draft,
  promoCode: string | null,
): QuoteRequest | null => {
  const { tripType, pickup, dropoff, pickupAt } = draft;
  if (!pickup || !pickupAt) {
    return null;
  }
  const hourly = tripType === 'hourly';
  const tipCents =
    draft.gratuity.kind === 'custom' ? customTipCents(draft.customTip) : null;
  return {
    type: tripType,
    pickup: place(pickup),
    ...(!hourly && dropoff ? { dropoff: place(dropoff) } : {}),
    ...(!hourly && draft.stops.length > 0
      ? { stops: draft.stops.map(place) }
      : {}),
    pickupAt,
    ...(tripType === 'round_trip' && draft.returnAt
      ? { returnAt: draft.returnAt }
      : {}),
    ...(hourly ? { hours: draft.hours } : {}),
    passengers: draft.passengers,
    suitcases: draft.suitcases,
    carryOns: draft.carryOns,
    childSeats: seatCountOf(draft),
    meetGreet: draft.meetGreet,
    ...(draft.gratuity.kind === 'bps' && draft.gratuity.bps > 0
      ? { gratuity: { bps: draft.gratuity.bps } }
      : tipCents && tipCents > 0
      ? { gratuity: { amount: tipCents } }
      : {}),
    ...(promoCode ? { promoCode } : {}),
  };
};

const WHEN_CODES = [
  'pickup_in_past',
  'too_far_ahead',
  'cross_border_notice',
  'return_before_pickup',
  'return_required',
  'hours_too_short',
];
const WHERE_CODES = ['no_route', 'dropoff_required'];
const WHERE_FIELDS = /^(pickup|dropoff|stops)(\.|\[|$)/;
const WHEN_FIELDS = /^(pickupAt|returnAt|hours)$/;

/**
 * The step that holds the value a quote error is about; null = not about
 * one value (network, rate_limited, maps_failed …): show it where we are.
 */
export const quoteErrorStep = (
  code: string | null,
  fields: string[],
): StepKey | null => {
  if (code && WHEN_CODES.includes(code)) {
    return 'when';
  }
  if (code && WHERE_CODES.includes(code)) {
    return 'where';
  }
  if (code === 'too_many_child_seats') {
    return 'extras';
  }
  if (fields.some(field => WHERE_FIELDS.test(field))) {
    return 'where';
  }
  if (fields.some(field => WHEN_FIELDS.test(field))) {
    return 'when';
  }
  if (code === 'validation_failed') {
    return 'when';
  }
  return null;
};

export const isSelectable = (option: QuoteOption) =>
  option.booking !== 'not_available' && option.fit !== 'too_small';

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const whoText = (draft: Draft) =>
  [
    plural(draft.passengers, 'passenger', 'passengers'),
    plural(draft.suitcases, 'suitcase', 'suitcases'),
    plural(draft.carryOns, 'carry-on', 'carry-ons'),
  ].join(' · ');

export const whenText = (draft: Draft, timezone: string) =>
  [
    draft.pickupAt ? formatDateTime(draft.pickupAt, timezone) : '',
    draft.tripType === 'hourly' ? plural(draft.hours, 'hour', 'hours') : '',
  ]
    .filter(Boolean)
    .join(' · ');

/** The page of one step: content that scrolls, a fixed footer under it. */
export const StepLayout = ({
  children,
  footer,
  top,
}: {
  children: ReactNode;
  footer?: ReactNode;
  /** Above the scrolling part (the small trip summary). */
  top?: ReactNode;
}) => {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const footerBottom = keyboard > 0 ? 12 : Math.max(insets.bottom, 16);
  return (
    <View style={[styles.flex, { marginBottom: keyboard }]}>
      {top}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          !footer && { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <CenteredColumn>{children}</CenteredColumn>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: footerBottom }]}>
          <CenteredColumn>{footer}</CenteredColumn>
        </View>
      ) : null}
    </View>
  );
};

/** Footer: optional price on the left, the Next button on the right. */
export const StepFooter = ({
  label = 'Next',
  onPress,
  disabled = false,
  loading = false,
  priceLabel,
  priceText,
  pricing = false,
  secondaryLabel,
  onSecondary,
}: {
  label?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  priceLabel?: string;
  priceText?: string;
  pricing?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) => {
  // Alone in the footer: the one main action of the step, full width.
  const alone = priceText === undefined && !(secondaryLabel && onSecondary);
  return (
    <View style={styles.footerRow}>
      {priceText !== undefined ? (
        <View style={styles.flex}>
          {priceLabel ? (
            <Text style={styles.footerLabel} numberOfLines={1}>
              {priceLabel}
            </Text>
          ) : null}
          {pricing ? (
            <Skeleton style={styles.footerSkeleton} />
          ) : (
            <Text style={styles.footerPrice} numberOfLines={1}>
              {priceText}
            </Text>
          )}
        </View>
      ) : secondaryLabel && onSecondary ? (
        <View style={styles.flex}>
          <Button
            label={secondaryLabel}
            variant="text"
            onPress={onSecondary}
            style={styles.secondary}
          />
        </View>
      ) : null}
      <Button
        label={label}
        onPress={onPress}
        disabled={disabled}
        loading={loading}
        fullWidth={alone}
        style={alone ? styles.flex : styles.footerButton}
      />
    </View>
  );
};

export const SectionTitle = ({
  children,
  action,
  onAction,
}: {
  children: string;
  action?: string;
  onAction?: () => void;
}) => (
  <View style={styles.titleRow}>
    <Text style={styles.sectionTitle}>{children}</Text>
    {action && onAction ? (
      <Button
        label={action}
        variant="text"
        size="sm"
        onPress={onAction}
        accessibilityLabel={`${action} ${children}`}
      />
    ) : null}
  </View>
);

export const Field = ({
  label,
  style,
  ...props
}: TextInputProps & { label: string }) => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[styles.input, props.multiline && styles.multiline, style]}
      placeholderTextColor={COLORS.placeholder}
      accessibilityLabel={label}
      {...props}
    />
  </View>
);

export const StepError = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) =>
  message ? (
    <View style={styles.errorGap}>
      <ErrorCard message={message} onAction={onRetry} />
    </View>
  ) : null;

/** price.lines and price.total, exactly as the API sent them. */
export const PriceBreakdown = ({
  price,
  currency,
  pricing,
  notIncluded,
}: {
  price: Price | null;
  currency: string;
  pricing: boolean;
  /** What the customer pays on top of this total. */
  notIncluded?: string;
}) => (
  <View style={[styles.card, styles.priceCard]}>
    {price ? (
      <>
        {price.lines.map((line, index) => (
          <View key={`${line.code}-${index}`} style={styles.priceRow}>
            <Text
              style={[
                styles.priceLabel,
                isDiscountLine(line) && styles.discount,
              ]}
            >
              {line.label}
              {line.quantity > 1 ? ` × ${line.quantity}` : ''}
            </Text>
            <Text
              style={[
                styles.priceAmount,
                isDiscountLine(line) && styles.discount,
              ]}
            >
              {formatMoney(line.amount)}
            </Text>
          </View>
        ))}
        <View style={[styles.priceRow, styles.totalRow]}>
          <Text style={styles.totalLabel}>Total ({currency})</Text>
          {pricing ? (
            <Skeleton style={styles.totalSkeleton} />
          ) : (
            <Text style={styles.totalAmount}>{formatMoney(price.total)}</Text>
          )}
        </View>
      </>
    ) : (
      <Text style={styles.priceLabel}>
        Price on request. The office will send you a price to accept before your
        trip is confirmed.
      </Text>
    )}
    {notIncluded ? (
      <View style={styles.notIncluded}>
        <Text style={styles.notIncludedText}>{notIncluded}</Text>
      </View>
    ) : null}
  </View>
);

/** Small summary of the trip on top of steps 4 to 6. */
export const TripSummary = ({
  draft,
  timezone,
  distanceKm,
}: {
  draft: Draft;
  timezone: string;
  distanceKm: number | null;
}) => (
  <View style={styles.summary}>
    <Text style={styles.summaryRoute} numberOfLines={1}>
      {draft.pickup?.address}
      {draft.tripType !== 'hourly' && draft.dropoff
        ? ` → ${draft.dropoff.address}`
        : ''}
    </Text>
    <Text style={styles.summaryMeta} numberOfLines={1}>
      {whenText(draft, timezone)}
      {draft.tripType !== 'hourly' && distanceKm !== null
        ? ` · ${Math.round(distanceKm)} km`
        : ''}
      {draft.stops.length > 0 && draft.tripType !== 'hourly'
        ? ` · ${plural(draft.stops.length, 'stop', 'stops')}`
        : ''}
    </Text>
  </View>
);

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 18, paddingBottom: 28 },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  footerButton: { minWidth: 140 },
  footerLabel: { fontSize: 12.5, color: COLORS.muted },
  footerPrice: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 2,
  },
  footerSkeleton: { width: 96, height: 22, marginTop: 4 },
  secondary: { alignSelf: 'flex-start', paddingHorizontal: 4 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  divider: { height: 1, backgroundColor: '#EFEAE0' },
  field: { paddingVertical: 8 },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E4EC',
    backgroundColor: '#FDFCF9',
    paddingHorizontal: 14,
    fontSize: 15,
    color: COLORS.ink,
  },
  multiline: { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' },
  hint: { fontSize: 13, lineHeight: 19, color: COLORS.muted, marginTop: 8 },
  errorGap: { marginTop: 16 },
  priceCard: { paddingVertical: 12 },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 5,
  },
  priceLabel: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
  },
  priceAmount: { fontSize: 14, fontWeight: '600', color: COLORS.ink },
  discount: { color: COLORS.success },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    marginTop: 8,
    paddingTop: 12,
    minHeight: 44,
  },
  totalLabel: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  totalAmount: { fontSize: 22, fontWeight: '700', color: COLORS.ink },
  notIncluded: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  notIncludedText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    color: COLORS.ink,
  },
  totalSkeleton: { width: 96, height: 24 },
  summary: {
    marginHorizontal: 18,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  summaryRoute: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  summaryMeta: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
});
