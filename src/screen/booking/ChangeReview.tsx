/**
 * Last step when changing a booked trip (guide 11e): the new answers, the
 * old price next to the new one and "Confirm change". No payment, contact
 * or terms: the booking keeps those.
 */
import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatMoney } from '../../api';
import type { Price, QuoteOption } from '../../store';
import { SummaryBlock } from '../BookingReview';
import { Button, COLORS, PrimaryButton } from '../ui';
import { gratuityText } from './StepExtras';
import {
  Draft,
  PriceBreakdown,
  SEATS,
  SectionTitle,
  StepError,
  StepKey,
  StepLayout,
  TRIP_TYPE_TABS,
  whenText,
  whoText,
} from './shared';

type ChangeReviewProps = {
  draft: Draft;
  option: QuoteOption | null;
  /** The booking's price now (null = the office has not priced it). */
  oldPrice: Price | null;
  promoCode: string | null;
  timezone: string;
  currency: string;
  isPricing: boolean;
  isFresh: boolean;
  priceError: string;
  onRetryPrice: () => void;
  changeError: string;
  /** too_late_to_change / trip_started: show a call button. */
  callOffice: string | null;
  isChanging: boolean;
  onEdit: (step: StepKey) => void;
  onConfirm: () => void;
};

const ChangeReview = ({
  draft,
  option,
  oldPrice,
  promoCode,
  timezone,
  currency,
  isPricing,
  isFresh,
  priceError,
  onRetryPrice,
  changeError,
  callOffice,
  isChanging,
  onEdit,
  onConfirm,
}: ChangeReviewProps) => {
  const hourly = draft.tripType === 'hourly';
  const newPrice =
    option && option.booking !== 'office_quote' ? option.price : null;
  const pricing = isPricing || !isFresh;
  const sameTotal =
    oldPrice !== null && newPrice !== null && oldPrice.total === newPrice.total;
  const seatsLine = SEATS.filter(seat => draft.seats[seat.type] > 0)
    .map(seat => `${draft.seats[seat.type]} × ${seat.label.toLowerCase()}`)
    .join(', ');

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
      <SummaryBlock
        title="Vehicle"
        onEdit={() => onEdit('vehicle')}
        lines={[option?.vehicle.name]}
      />
      <SummaryBlock
        title="Extras"
        onEdit={() => onEdit('extras')}
        lines={[
          `Child seats: ${seatsLine || 'none'}`,
          `Gratuity: ${gratuityText(draft)}`,
          promoCode ? `Promo code: ${promoCode}` : null,
        ]}
      />

      <SectionTitle>Price</SectionTitle>
      {priceError && !isFresh ? (
        <StepError message={priceError} onRetry={onRetryPrice} />
      ) : (
        <>
          <View style={styles.compare}>
            <View style={styles.compareSide}>
              <Text style={styles.compareLabel}>NOW</Text>
              <Text style={[styles.oldPrice, !sameTotal && styles.struck]}>
                {oldPrice ? formatMoney(oldPrice.total) : 'Price on request'}
              </Text>
            </View>
            <Text style={styles.arrow}>→</Text>
            <View style={[styles.compareSide, styles.compareRight]}>
              <Text style={styles.compareLabel}>NEW</Text>
              <Text style={styles.newPrice}>
                {pricing
                  ? '…'
                  : newPrice
                  ? formatMoney(newPrice.total)
                  : 'Price on request'}
              </Text>
            </View>
          </View>
          <Text style={styles.hint}>
            {pricing
              ? 'Getting the new price…'
              : sameTotal
              ? 'Same price: your trip changes at once.'
              : 'The price is different: the office confirms your change first. Your trip stays as it is until then.'}
          </Text>
          <PriceBreakdown
            price={newPrice}
            currency={currency}
            pricing={pricing}
          />
        </>
      )}

      {changeError ? (
        <View style={styles.errorGap}>
          <StepError message={changeError} />
          {callOffice ? (
            <Button
              label={`Call the office ${callOffice}`}
              variant="secondary"
              size="sm"
              onPress={() =>
                Linking.openURL(
                  `tel:${callOffice.replace(/[^+\d]/g, '')}`,
                ).catch(() => {})
              }
              style={styles.call}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.confirm}>
        <PrimaryButton
          label="Confirm change"
          tone="gold"
          loading={isChanging}
          disabled={pricing || !option || isChanging}
          onPress={onConfirm}
        />
      </View>
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  compare: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  compareSide: { flex: 1 },
  compareRight: { alignItems: 'flex-end' },
  compareLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 4,
  },
  oldPrice: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.muted,
  },
  struck: { textDecorationLine: 'line-through' },
  newPrice: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  arrow: { fontSize: 20, color: COLORS.brandDark },
  hint: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.muted,
    marginBottom: 12,
  },
  errorGap: { marginTop: 16 },
  call: { alignSelf: 'center', marginTop: 12 },
  confirm: { marginTop: 20 },
});

export default ChangeReview;
