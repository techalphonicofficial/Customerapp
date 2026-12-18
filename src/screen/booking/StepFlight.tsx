/**
 * Step 5 "Flight": only when the quote says airport.pickup or
 * airport.returnPickup. Everything is optional; Meet & Greet is chosen here.
 */
import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { formatMoney } from '../../api';
import { COLORS } from '../ui';
import {
  Draft,
  Field,
  SectionTitle,
  StepError,
  StepFooter,
  StepLayout,
  styles as shared,
  UpdateDraft,
} from './shared';

type StepFlightProps = {
  draft: Draft;
  update: UpdateDraft;
  airportPickup: boolean;
  returnPickup: boolean;
  meetGreetFee: number;
  error: string;
  onRetry?: () => void;
  priceText: string;
  isPricing: boolean;
  canContinue: boolean;
  onSkip: () => void;
  onNext: () => void;
  top?: React.ReactNode;
  /**
   * Changing a booked trip: only Meet & Greet (it changes the price). The
   * flight and name sign are edited with "Edit details" on the trip screen.
   */
  changeMode?: boolean;
};

const isShortFlight = (value: string) => value.trim().length === 1;

export const flightProblem = (
  draft: Draft,
  airportPickup: boolean,
  returnPickup: boolean,
) =>
  (airportPickup && isShortFlight(draft.flight)) ||
  (returnPickup && isShortFlight(draft.returnFlight))
    ? 'Enter the full flight number, like AC 123.'
    : null;

const StepFlight = ({
  draft,
  update,
  airportPickup,
  returnPickup,
  meetGreetFee,
  error,
  onRetry,
  priceText,
  isPricing,
  canContinue,
  onSkip,
  onNext,
  top,
  changeMode = false,
}: StepFlightProps) => {
  const problem = changeMode
    ? null
    : flightProblem(draft, airportPickup, returnPickup);
  return (
    <StepLayout
      top={top}
      footer={
        <StepFooter
          onPress={onNext}
          disabled={!canContinue || problem !== null}
          priceLabel="Total"
          priceText={priceText}
          pricing={isPricing}
        />
      }
    >
      <Text style={styles.intro}>
        {changeMode
          ? 'Your flight number and name sign stay as they are. Change them with "Edit details" on your trip.'
          : 'Your chauffeur follows your flight and waits if it lands late. You can skip this and add it later.'}
      </Text>

      {airportPickup && !changeMode ? (
        <>
          <SectionTitle action="Skip" onAction={onSkip}>
            Arriving flight
          </SectionTitle>
          <View style={shared.card}>
            <Field
              label="Flight number (optional)"
              value={draft.flight}
              onChangeText={flight => update({ flight })}
              placeholder="AC 123"
              autoCapitalize="characters"
              maxLength={12}
            />
            <Field
              label="Airline (optional)"
              value={draft.airline}
              onChangeText={airline => update({ airline })}
              placeholder="Air Canada"
              maxLength={80}
            />
          </View>
        </>
      ) : null}

      {returnPickup && !changeMode ? (
        <>
          <SectionTitle
            action={airportPickup ? undefined : 'Skip'}
            onAction={airportPickup ? undefined : onSkip}
          >
            Return flight
          </SectionTitle>
          <View style={shared.card}>
            <Field
              label="Flight number (optional)"
              value={draft.returnFlight}
              onChangeText={returnFlight => update({ returnFlight })}
              placeholder="AC 456"
              autoCapitalize="characters"
              maxLength={12}
            />
            <Field
              label="Airline (optional)"
              value={draft.returnAirline}
              onChangeText={returnAirline => update({ returnAirline })}
              placeholder="Air Canada"
              maxLength={80}
            />
          </View>
        </>
      ) : null}

      <SectionTitle>At arrivals</SectionTitle>
      <View style={shared.card}>
        {changeMode ? null : (
          <Field
            label="Name on the sign (optional)"
            value={draft.nameSign}
            onChangeText={nameSign => update({ nameSign })}
            placeholder="Who are we meeting?"
            maxLength={120}
          />
        )}
        {airportPickup ? (
          <View style={styles.switchRow}>
            <View style={shared.flex}>
              <Text style={styles.rowLabel}>Meet &amp; Greet</Text>
              <Text style={styles.rowHint}>
                Your chauffeur waits inside at arrivals with your name ·{' '}
                {formatMoney(meetGreetFee)}
              </Text>
            </View>
            <Switch
              value={draft.meetGreet}
              onValueChange={meetGreet => update({ meetGreet })}
              trackColor={{ false: '#D5D9E2', true: COLORS.brand }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Meet and Greet"
            />
          </View>
        ) : null}
      </View>

      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <StepError message={error} onRetry={onRetry} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
  },
  rowLabel: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  rowHint: { fontSize: 12, lineHeight: 17, color: COLORS.muted, marginTop: 2 },
  problem: { fontSize: 13, color: COLORS.error, marginTop: 12 },
});

export default StepFlight;
