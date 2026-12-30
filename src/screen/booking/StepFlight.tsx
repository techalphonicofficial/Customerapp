/**
 * Step 5 "Flight": trips from or to an airport. A pickup at the airport needs
 * the flight number, a drop-off may have one; Meet & Greet is chosen here.
 */
import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { formatMoney } from '../../api';
import { COLORS } from '../ui';
import FlightFields from './FlightFields';
import { flightProblem, FlightNeeds, signProblem } from './flights';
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
  needs: FlightNeeds;
  meetGreetKind: 'priced' | 'request' | null;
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

const StepFlight = ({
  draft,
  update,
  needs,
  meetGreetKind,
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
  const { arrival, returnArrival, departure } = needs;
  const noSign = changeMode ? null : signProblem(draft, meetGreetKind);
  const problem = changeMode ? null : flightProblem(draft, needs) ?? noSign;
  const isRequired = arrival === 'required' || returnArrival === 'required';
  const canSkip = !isRequired && !noSign;
  // One "Skip" on the page, and only when nothing has to be filled in.
  const skip = canSkip ? { action: 'Skip', onAction: onSkip } : {};
  const isPriced = meetGreetKind === 'priced';
  const isMeetGreet = isPriced ? draft.meetGreet : draft.meetGreetRequest;
  const hasArrival = arrival !== null || returnArrival !== null;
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
          : isRequired
          ? 'We need your flight number for an airport pickup. Your chauffeur follows the flight and waits if it lands late.'
          : hasArrival
          ? 'Your chauffeur follows your flight and waits if it lands late. You can skip this.'
          : 'Tell us your flight, so your chauffeur knows the terminal. You can skip this.'}
      </Text>

      {arrival && !changeMode ? (
        <>
          <SectionTitle {...skip}>Arriving flight</SectionTitle>
          <View style={shared.card}>
            <FlightFields
              required={arrival === 'required'}
              airline={draft.airline}
              number={draft.flight}
              onChange={({ airline = draft.airline, number = draft.flight }) =>
                update({ airline: airline, flight: number })
              }
            />
          </View>
        </>
      ) : null}

      {departure && !changeMode ? (
        <>
          <SectionTitle {...(arrival ? {} : skip)}>
            Departing flight
          </SectionTitle>
          <View style={shared.card}>
            <FlightFields
              required={false}
              airline={draft.departureAirline}
              number={draft.departureFlight}
              onChange={({
                airline = draft.departureAirline,
                number = draft.departureFlight,
              }) =>
                update({ departureAirline: airline, departureFlight: number })
              }
            />
          </View>
        </>
      ) : null}

      {returnArrival && !changeMode ? (
        <>
          <SectionTitle {...(arrival || departure ? {} : skip)}>
            Return flight
          </SectionTitle>
          <View style={shared.card}>
            <FlightFields
              required={returnArrival === 'required'}
              airline={draft.returnAirline}
              number={draft.returnFlight}
              onChange={({
                airline = draft.returnAirline,
                number = draft.returnFlight,
              }) => update({ returnAirline: airline, returnFlight: number })}
            />
          </View>
        </>
      ) : null}

      {meetGreetKind ? (
        <>
          <SectionTitle>At arrivals</SectionTitle>
          <View style={shared.card}>
            <View style={styles.switchRow}>
              <View style={shared.flex}>
                <Text style={styles.rowLabel}>Meet &amp; Greet</Text>
                <Text style={styles.rowHint}>
                  Your chauffeur waits inside at arrivals with your name ·{' '}
                  {formatMoney(meetGreetFee)}
                </Text>
              </View>
              <Switch
                value={isMeetGreet}
                onValueChange={on =>
                  update(
                    isPriced ? { meetGreet: on } : { meetGreetRequest: on },
                  )
                }
                trackColor={{ false: '#D5D9E2', true: COLORS.brand }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Meet and Greet"
              />
            </View>
            {isMeetGreet && !changeMode ? (
              <Field
                label="Name on the sign"
                value={draft.nameSign}
                onChangeText={nameSign => update({ nameSign })}
                placeholder="Who are we meeting?"
                maxLength={120}
              />
            ) : null}
          </View>
        </>
      ) : null}

      {problem ? (
        <Text style={[styles.problem, problem.missing && styles.missing]}>
          {problem.text}
        </Text>
      ) : null}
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
  missing: { color: COLORS.muted },
});

export default StepFlight;
