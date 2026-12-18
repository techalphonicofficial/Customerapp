/**
 * Step 6 "Extras": child seats, gratuity, promo code and a note. Seats and
 * gratuity change the price: the screen asks for a new quote (guide 10b).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../../api';
import type { Price, Quote } from '../../store';
import { PromoCodeBox } from '../promo';
import { Chip, COLORS, Stepper } from '../ui';
import {
  customTipCents,
  Draft,
  Field,
  PriceBreakdown,
  SEATS,
  SectionTitle,
  seatCountOf,
  StepError,
  StepFooter,
  StepLayout,
  styles as shared,
  UpdateDraft,
} from './shared';

type StepExtrasProps = {
  draft: Draft;
  update: UpdateDraft;
  rules: {
    childSeatFee: number;
    maxChildSeats: number;
    gratuityOptions: number[];
    gratuityDefaultBps: number;
  };
  currency: string;
  quote: Quote | null;
  price: Price | null;
  isPricing: boolean;
  canContinue: boolean;
  error: string;
  onRetry?: () => void;
  promoCode: string | null;
  promoError: string;
  isApplyingPromo: boolean;
  onApplyPromo: (code: string) => void;
  onRemovePromo: () => void;
  priceText: string;
  onNext: () => void;
  top?: React.ReactNode;
  /** Changing a booked trip: the note is edited with "Edit details". */
  changeMode?: boolean;
};

/** Percent buttons from app-config, the default one always among them. */
export const tipButtons = (options: number[], defaultBps: number) => {
  const list = options.map(percent => Math.round(percent * 100));
  if (defaultBps > 0 && !list.includes(defaultBps)) {
    list.push(defaultBps);
    list.sort((a, b) => a - b);
  }
  return list;
};

const percentText = (bps: number) => `${bps / 100}%`;

export const gratuityText = (draft: Draft) => {
  switch (draft.gratuity.kind) {
    case 'bps':
      return draft.gratuity.bps > 0
        ? percentText(draft.gratuity.bps)
        : 'No tip';
    case 'custom': {
      const cents = customTipCents(draft.customTip);
      return cents && cents > 0 ? formatMoney(cents) : 'No tip';
    }
    default:
      return 'No tip';
  }
};

const StepExtras = ({
  draft,
  update,
  rules,
  currency,
  quote,
  price,
  isPricing,
  canContinue,
  error,
  onRetry,
  promoCode,
  promoError,
  isApplyingPromo,
  onApplyPromo,
  onRemovePromo,
  priceText,
  onNext,
  top,
  changeMode = false,
}: StepExtrasProps) => {
  const seatCount = seatCountOf(draft);
  const tips = tipButtons(rules.gratuityOptions, rules.gratuityDefaultBps);
  const customInvalid =
    draft.gratuity.kind === 'custom' &&
    draft.customTip.trim() !== '' &&
    customTipCents(draft.customTip) === null;

  return (
    <StepLayout
      top={top}
      footer={
        <StepFooter
          onPress={onNext}
          disabled={!canContinue || customInvalid}
          priceLabel="Total"
          priceText={priceText}
          pricing={isPricing}
        />
      }
    >
      {rules.maxChildSeats > 0 ? (
        <>
          <SectionTitle>Child seats</SectionTitle>
          <View style={shared.card}>
            {SEATS.map(seat => (
              <Stepper
                key={seat.type}
                label={seat.label}
                hint={`${formatMoney(rules.childSeatFee)} each`}
                value={draft.seats[seat.type]}
                min={0}
                max={
                  draft.seats[seat.type] +
                  Math.max(0, rules.maxChildSeats - seatCount)
                }
                onChange={count =>
                  update({ seats: { ...draft.seats, [seat.type]: count } })
                }
              />
            ))}
          </View>
          <Text style={shared.hint}>
            Up to {rules.maxChildSeats} child{' '}
            {rules.maxChildSeats === 1 ? 'seat' : 'seats'} per trip.
          </Text>
        </>
      ) : null}

      <SectionTitle>Gratuity</SectionTitle>
      <View style={styles.chips}>
        {tips.map(bps => (
          <Chip
            key={bps}
            label={percentText(bps)}
            selected={
              draft.gratuity.kind === 'bps' && draft.gratuity.bps === bps
            }
            onPress={() => update({ gratuity: { kind: 'bps', bps } })}
          />
        ))}
        <Chip
          label="Custom"
          selected={draft.gratuity.kind === 'custom'}
          onPress={() => update({ gratuity: { kind: 'custom' } })}
        />
        <Chip
          label="No tip"
          selected={draft.gratuity.kind === 'none'}
          onPress={() => update({ gratuity: { kind: 'none' } })}
        />
      </View>
      {draft.gratuity.kind === 'custom' ? (
        <View style={styles.customTip}>
          <Field
            label={`Tip amount (${currency})`}
            value={draft.customTip}
            onChangeText={customTip => update({ customTip })}
            placeholder="20.00"
            keyboardType="decimal-pad"
            maxLength={8}
          />
          {customInvalid ? (
            <Text style={styles.invalid}>
              Enter an amount like 20 or 12.50.
            </Text>
          ) : null}
        </View>
      ) : null}

      <SectionTitle>Promo code</SectionTitle>
      <PromoCodeBox
        quotePromo={quote?.promo}
        activeCode={promoCode}
        error={
          promoError || (promoCode ? quote?.promo?.error?.message ?? '' : '')
        }
        isApplying={isApplyingPromo}
        onApply={onApplyPromo}
        onRemove={onRemovePromo}
      />

      {changeMode ? null : (
        <>
          <SectionTitle>Note for your chauffeur</SectionTitle>
          <View style={shared.card}>
            <Field
              label="Note (optional)"
              value={draft.notes}
              onChangeText={notes => update({ notes })}
              placeholder="Gate code, special requests…"
              multiline
              maxLength={1000}
            />
          </View>
        </>
      )}

      <SectionTitle>Price</SectionTitle>
      <PriceBreakdown price={price} currency={currency} pricing={isPricing} />
      <StepError message={error} onRetry={onRetry} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  customTip: { marginTop: 8 },
  invalid: { fontSize: 13, color: COLORS.error, marginTop: 2 },
});

export default StepExtras;
