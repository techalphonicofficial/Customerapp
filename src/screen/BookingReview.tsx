/**
 * Step 7 "Review and book" (guide 10c): every answer with an Edit link, the
 * price, who travels, the way to pay, the terms and "Slide to book".
 */
import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { formatMoney, formatDateTime } from '../api';
import {
  Quote,
  QuoteOption,
  useAppConfigStore,
  useAuthStore,
  useBookingStore,
} from '../store';
import type { BookingPaymentMethod } from '../store/bookingTypes';
import { gratuityText } from './booking/StepExtras';
import { methodLabel, PaymentChoices } from './booking/paymentChoices';
import { VehiclePhotos } from './carPhotos';
import { fullFlightNumber } from './booking/airlines';
import {
  FlightNeeds,
  wantsMeetGreet,
  withMeetGreetFee,
} from './booking/flights';
import {
  Draft,
  Field,
  PriceBreakdown,
  SEATS,
  SectionTitle,
  StepError,
  StepKey,
  StepLayout,
  styles as shared,
  TRIP_TYPE_TABS,
  UpdateDraft,
  whenText,
  whoText,
} from './booking/shared';
import { Button, Chip, COLORS, Skeleton, SlideToConfirm } from './ui';

type BookingReviewProps = {
  draft: Draft;
  update: UpdateDraft;
  quote: Quote | null;
  option: QuoteOption | null;
  /** Step 5 is part of this booking. */
  hasFlightStep: boolean;
  needs: FlightNeeds;
  meetGreetKind: 'priced' | 'request' | null;
  /** The Meet & Greet fee when the API leaves it out of its price; else 0. */
  extraFee: number;
  promoCode: string | null;
  payment: PaymentChoices;
  isPricing: boolean;
  /** The price on screen is for these answers. */
  isFresh: boolean;
  priceError: string;
  onRetryPrice: () => void;
  bookingError: string;
  onEdit: (step: StepKey) => void;
  onConfirm: () => void;
  onOpenLogin: () => void;
};

/** Built only from app-config, so the office's rules are never hardcoded. */
export const cardInfoText = ({
  cardChargeTiming,
  chargeBeforePickupHours,
  cardExtras,
}: {
  cardChargeTiming: 'at_booking' | 'before_pickup' | 'after_trip';
  chargeBeforePickupHours: number;
  cardExtras: 'card' | 'cash';
}) => {
  const timing =
    cardChargeTiming === 'before_pickup'
      ? `Your card is charged ${chargeBeforePickupHours} hours before pickup.`
      : cardChargeTiming === 'after_trip'
      ? 'Your card is charged after the trip.'
      : 'Your card is charged when you book.';
  return cardExtras === 'card'
    ? `${timing} Waiting time, tolls and parking are added to the card after the trip.`
    : timing;
};

const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());
const isPhone = (value: string) => value.replace(/\D/g, '').length >= 10;

/** Contact needed: guests always, signed in only when booking for others. */
export const contactNeeded = (draft: Draft, isAuthenticated: boolean) =>
  !isAuthenticated || draft.forSomeoneElse;

export const SummaryBlock = ({
  title,
  lines,
  onEdit,
}: {
  title: string;
  lines: (string | null | false | undefined)[];
  onEdit: () => void;
}) => (
  <View style={styles.block}>
    <View style={styles.blockTop}>
      <Text style={styles.blockTitle}>{title.toUpperCase()}</Text>
      <Button
        variant="text"
        size="sm"
        style={styles.edit}
        label="Edit"
        onPress={onEdit}
        accessibilityLabel={`Edit ${title}`}
      />
    </View>
    {lines.filter(Boolean).map((line, index) => (
      <Text key={index} style={styles.blockLine}>
        {line}
      </Text>
    ))}
  </View>
);

const BookingReview = ({
  draft,
  update,
  quote,
  option,
  hasFlightStep,
  needs,
  meetGreetKind,
  extraFee,
  promoCode,
  payment,
  isPricing,
  isFresh,
  priceError,
  onRetryPrice,
  bookingError,
  onEdit,
  onConfirm,
  onOpenLogin,
}: BookingReviewProps) => {
  const config = useAppConfigStore(state => state.config);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const account = useAuthStore(state => state.account);
  const isBooking = useBookingStore(state => state.isBooking);
  const { timezone, currency, booking: rules } = config;
  const hourly = draft.tripType === 'hourly';

  const mustSignIn = !isAuthenticated && !config.auth.allowGuestBooking;
  const needsContact = contactNeeded(draft, isAuthenticated);
  const { contact } = draft;
  const updateContact = (patch: Partial<Draft['contact']>) =>
    update({ contact: { ...contact, ...patch } });
  const contactComplete =
    !needsContact ||
    (contact.name.trim().length > 0 &&
      isPhone(contact.phone) &&
      isEmail(contact.email));

  const method = draft.paymentMethod;
  const missing = !contactComplete
    ? needsContact && isAuthenticated
      ? 'Enter the name, phone and email of the person travelling.'
      : 'Enter your name, phone and email to book.'
    : !method
    ? payment.isLoading
      ? 'Loading the ways to pay…'
      : 'Choose a way to pay.'
    : !draft.acceptTerms
    ? 'Accept the terms to book.'
    : '';

  const seatsLine = SEATS.filter(seat => draft.seats[seat.type] > 0)
    .map(seat => `${draft.seats[seat.type]} × ${seat.label.toLowerCase()}`)
    .join(', ');

  const flightLine = (number: string, airline: string, label: string) =>
    number.trim()
      ? `${label}: ${fullFlightNumber(airline, number)}${
          airline.trim() ? ` · ${airline.trim()}` : ''
        }`
      : `${label}: not added`;

  const paymentInfo = (value: BookingPaymentMethod) => {
    switch (value) {
      case 'card':
        return cardInfoText(rules);
      case 'in_car':
        return rules.inCarText;
      case 'invoice':
        return 'Billed to your company. Nothing to pay in the app or in the car.';
      default:
        return '';
    }
  };

  const optionNote =
    option?.booking === 'office_approval'
      ? 'The office will confirm'
      : option?.booking === 'office_quote' || !option?.price
      ? 'Price on request'
      : '';

  return (
    <StepLayout>
      <SummaryBlock
        title={`Where · ${TRIP_TYPE_TABS[draft.tripType]}`}
        onEdit={() => onEdit('where')}
        lines={[
          `From: ${draft.pickup?.address ?? ''}`,
          ...(hourly
            ? []
            : draft.stops.map(
                (stop, index) => `Stop ${index + 1}: ${stop.address}`,
              )),
          !hourly && draft.dropoff ? `To: ${draft.dropoff.address}` : null,
        ]}
      />
      <SummaryBlock
        title="When"
        onEdit={() => onEdit('when')}
        lines={[
          whenText(draft, timezone),
          draft.tripType === 'round_trip' && draft.returnAt
            ? `Return: ${formatDateTime(draft.returnAt, timezone)}`
            : null,
        ]}
      />
      <SummaryBlock
        title="Who"
        onEdit={() => onEdit('when')}
        lines={[whoText(draft)]}
      />
      {option ? (
        <View style={styles.photos}>
          <VehiclePhotos vehicle={option.vehicle} />
        </View>
      ) : null}
      <SummaryBlock
        title="Vehicle"
        onEdit={() => onEdit('vehicle')}
        lines={[
          option?.vehicle.name,
          optionNote,
          quote && !hourly
            ? `${Math.round(quote.distanceKm)} km · about ${Math.round(
                quote.durationMinutes,
              )} min`
            : null,
        ]}
      />
      {hasFlightStep ? (
        <SummaryBlock
          title="Flight"
          onEdit={() => onEdit('flight')}
          lines={[
            needs.arrival
              ? flightLine(draft.flight, draft.airline, 'Flight')
              : null,
            needs.departure && draft.departureFlight.trim()
              ? flightLine(
                  draft.departureFlight,
                  draft.departureAirline,
                  'Departing flight',
                )
              : null,
            needs.returnArrival
              ? flightLine(
                  draft.returnFlight,
                  draft.returnAirline,
                  'Return flight',
                )
              : null,
            wantsMeetGreet(draft, meetGreetKind) && draft.nameSign.trim()
              ? `Name sign: ${draft.nameSign.trim()}`
              : null,
            meetGreetKind
              ? `Meet & Greet: ${
                  wantsMeetGreet(draft, meetGreetKind) ? 'Yes' : 'No'
                }`
              : null,
          ]}
        />
      ) : null}
      <SummaryBlock
        title="Extras"
        onEdit={() => onEdit('extras')}
        lines={[
          `Child seats: ${seatsLine || 'none'}`,
          `Gratuity: ${gratuityText(draft)}`,
          promoCode ? `Promo code: ${promoCode}` : null,
          draft.notes.trim() ? `Note: ${draft.notes.trim()}` : null,
        ]}
      />

      <SectionTitle>Price</SectionTitle>
      {priceError && !isFresh ? (
        <StepError message={priceError} onRetry={onRetryPrice} />
      ) : (
        <PriceBreakdown
          price={
            option?.price && option.booking !== 'office_quote'
              ? withMeetGreetFee(option.price, extraFee)
              : null
          }
          currency={currency}
          pricing={isPricing || !isFresh}
          notIncluded={
            extraFee > 0 && option?.price && option.booking !== 'office_quote'
              ? `${formatMoney(
                  option.price.total,
                )} is for the ride. The ${formatMoney(
                  extraFee,
                )} for Meet & Greet is paid separately.`
              : undefined
          }
        />
      )}

      {mustSignIn ? (
        <View style={styles.signInCard}>
          <Text style={styles.signInTitle}>Sign in to book</Text>
          <Text style={styles.signInText}>
            It takes a minute. Your trip stays here while you sign in.
          </Text>
          <Button size="sm" label="Sign in" onPress={onOpenLogin} />
        </View>
      ) : (
        <>
          <SectionTitle
            action={isAuthenticated ? undefined : 'Sign in'}
            onAction={isAuthenticated ? undefined : onOpenLogin}
          >
            {isAuthenticated ? 'Who is this ride for?' : 'Your details'}
          </SectionTitle>
          <View style={shared.card}>
            {isAuthenticated ? (
              <View style={styles.switchRow}>
                <View style={shared.flex}>
                  <Text style={styles.rowLabel}>Booking for someone else</Text>
                  <Text style={styles.rowHint}>
                    {draft.forSomeoneElse
                      ? 'Enter their details. The chauffeur contacts them.'
                      : `Off: this ride is for you${
                          account?.name ? `, ${account.name}` : ''
                        }.`}
                  </Text>
                </View>
                <Switch
                  value={draft.forSomeoneElse}
                  onValueChange={forSomeoneElse => update({ forSomeoneElse })}
                  trackColor={{ false: '#D5D9E2', true: COLORS.brand }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="Booking for someone else"
                />
              </View>
            ) : null}
            {needsContact ? (
              <>
                <Field
                  label={draft.forSomeoneElse ? 'Their full name' : 'Full name'}
                  value={contact.name}
                  onChangeText={name => updateContact({ name })}
                  autoComplete="name"
                  maxLength={120}
                />
                <Field
                  label={
                    draft.forSomeoneElse
                      ? 'Their mobile number'
                      : 'Mobile number'
                  }
                  value={contact.phone}
                  onChangeText={phone => updateContact({ phone })}
                  placeholder="+1 416 555 1234"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  maxLength={30}
                />
                <Field
                  label={draft.forSomeoneElse ? 'Their email' : 'Email'}
                  value={contact.email}
                  onChangeText={email => updateContact({ email })}
                  placeholder="name@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  maxLength={190}
                />
              </>
            ) : null}
          </View>

          <SectionTitle>Payment</SectionTitle>
          {payment.methods.length === 0 ? (
            payment.isLoading ? (
              <Skeleton style={styles.paySkeleton} />
            ) : (
              <Text style={styles.payInfo}>
                No way to pay is open right now. Please call the office.
              </Text>
            )
          ) : payment.methods.length > 1 ? (
            <View style={styles.chips}>
              {payment.methods.map(value => (
                <Chip
                  key={value}
                  label={methodLabel(value, payment.companyName)}
                  selected={method === value}
                  onPress={() => update({ paymentMethod: value })}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.payOnly}>
              {methodLabel(payment.methods[0], payment.companyName)}
            </Text>
          )}
          {method && paymentInfo(method) ? (
            <Text style={styles.payInfo}>{paymentInfo(method)}</Text>
          ) : null}
          {method === 'invoice' ? (
            <View style={[shared.card, styles.refCard]}>
              <Field
                label="Reference (PO, cost centre, guest name)"
                value={draft.companyRef}
                onChangeText={companyRef => update({ companyRef })}
                placeholder="Optional"
                maxLength={80}
              />
            </View>
          ) : null}
        </>
      )}

      <TouchableOpacity
        style={styles.terms}
        onPress={() => update({ acceptTerms: !draft.acceptTerms })}
        activeOpacity={0.75}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: draft.acceptTerms }}
      >
        <View style={[styles.checkbox, draft.acceptTerms && styles.checkboxOn]}>
          {draft.acceptTerms ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
        <Text style={styles.termsText}>
          I agree to the terms. {rules.termsText}
        </Text>
      </TouchableOpacity>

      {bookingError ? (
        <View style={styles.errorGap}>
          <StepError message={bookingError} />
        </View>
      ) : null}

      {mustSignIn ? (
        <Button fullWidth label="Sign in to book" onPress={onOpenLogin} />
      ) : (
        <>
          <SlideToConfirm
            label="Slide to book"
            loading={isBooking}
            disabled={missing !== '' || isPricing || !isFresh || !option}
            onConfirm={onConfirm}
          />
          {missing ? <Text style={styles.missing}>{missing}</Text> : null}
        </>
      )}
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  block: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  photos: { marginBottom: 10 },
  blockTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  blockTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
  },
  // The text button's own side padding lines its label up with the card.
  edit: { marginRight: -12, marginVertical: -6 },
  blockLine: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.ink,
  },
  signInCard: {
    gap: 8,
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.brandTint,
  },
  signInTitle: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  signInText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.text,
    marginBottom: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
  },
  rowLabel: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  rowHint: { fontSize: 12, lineHeight: 17, color: COLORS.muted, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  payOnly: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  paySkeleton: { height: 40, borderRadius: 20 },
  payInfo: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
    marginTop: 10,
  },
  refCard: { marginTop: 12 },
  terms: { flexDirection: 'row', gap: 12, marginTop: 24, marginBottom: 20 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: COLORS.placeholder,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxOn: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  checkmark: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  termsText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: COLORS.muted },
  errorGap: { marginBottom: 16 },
  missing: {
    textAlign: 'center',
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 10,
  },
});

export default BookingReview;
