import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime, formatMoney } from '../api';
import {
  CancelMoney,
  Trip,
  TRIP_TYPE_LABELS,
  useAppConfigStore,
  usePushStore,
  useTripsStore,
} from '../store';
import type { BookingDetailsPatch, TripBooking } from '../store/useTripsStore';
import { VehiclePhotos } from './carPhotos';
import FlightFields from './booking/FlightFields';
import { fullFlightNumber, isFlightNumber } from './booking/airlines';
import { Field } from './booking/shared';
import { STATUS_LABELS } from './JourneysScreen';
import { PaymentCard, paymentMethodText, timelineText } from './payments';
import { BookingPromoRow, isDiscountLine } from './promo';
import { RatingSheetBody, TripRatingCard } from './rating';
import { CancelMoneyInfo, RefundStatusCard } from './refunds';
import TripChatScreen from './TripChatScreen';
import TripLegCard, {
  currentLeg,
  isLegFinished,
  PayChauffeurCard,
  PickupCodeCard,
} from './TripLegCard';
import {
  BottomSheet,
  Button,
  ButtonRow,
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  PageTransition,
  Skeleton,
  useKeyboardSpace,
} from './ui';

type JourneyDetailScreenProps = {
  tripId: string;
  onBack: () => void;
  /**
   * "Change trip": opens the booking steps filled from this booking;
   * onChanged gets the booking back after POST …/change.
   */
  onChangeTrip?: (
    booking: TripBooking,
    onChanged: (updated: TripBooking) => void,
  ) => void;
  /** "Book again" on a finished, cancelled or declined trip. */
  onBookAgain?: (booking: TripBooking) => void;
};

/** What "Edit details" lets the customer change (PATCH …/details). */
type DetailsForm = {
  flight: string;
  airline: string;
  returnFlight: string;
  returnAirline: string;
  nameSign: string;
  notes: string;
};

type FlightValue = { number: string; airline: string | null } | null;

const textOrNull = (value: string) => value.trim() || null;

const flightValue = (number: string, airline: string): FlightValue =>
  number.trim()
    ? {
        number: fullFlightNumber(airline, number),
        airline: textOrNull(airline),
      }
    : null;

const sameFlight = (a: FlightValue, b: FlightValue | undefined) =>
  (a?.number ?? null) === (b?.number ?? null) &&
  (a?.airline ?? null) === (b?.airline ?? null);

/** The API marks airport pickups on each leg (not in the shared type yet). */
const isAirportLeg = (leg: Trip | null) =>
  Boolean(
    leg &&
      ((leg as Trip & { airportPickup?: boolean }).airportPickup || leg.flight),
  );

/** While a ride is not over, the trip is reloaded this often. */
const REFRESH_MS = 30000;

/** Booking states with nothing more to come. */
const CLOSED = ['completed', 'cancelled', 'declined'];

const JourneyDetailScreen = ({
  tripId,
  onBack,
  onChangeTrip,
  onBookAgain,
}: JourneyDetailScreenProps) => {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const { height: windowHeight } = useWindowDimensions();
  const { timezone, currency, supportPhone } = useAppConfigStore(
    state => state.config,
  );
  const fetchTrip = useTripsStore(state => state.fetchTrip);
  const cancelTrip = useTripsStore(state => state.cancelTrip);
  const cancelReturn = useTripsStore(state => state.cancelReturn);
  const acceptPrice = useTripsStore(state => state.acceptPrice);
  const updateDetails = useTripsStore(state => state.updateDetails);
  const withdrawChange = useTripsStore(state => state.withdrawChange);

  const [trip, setTrip] = useState<TripBooking | null>(null);
  const [error, setError] = useState('');
  /** Something changed meanwhile (409): the trip was reloaded. */
  const [notice, setNotice] = useState('');
  const [details, setDetails] = useState<DetailsForm | null>(null);
  const [detailsError, setDetailsError] = useState('');
  const [detailsCall, setDetailsCall] = useState(false);
  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  /** 409 fee_changed: the sheet asks again with the new fee. */
  const [feeChanged, setFeeChanged] = useState(false);
  /** The leg whose chat with the chauffeur is open. */
  const [chatLegId, setChatLegId] = useState<string | null>(null);
  /** The leg rated in the sheet (from the "trip finished" push). */
  const [rateLegId, setRateLegId] = useState<string | null>(null);
  /** Round trip: the "Cancel return trip" sheet (section 11d-2). */
  const [isReturnOpen, setIsReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  /** 409 fee_changed: the new fee from error.details.fee. */
  const [returnFeeOverride, setReturnFeeOverride] = useState<number | null>(
    null,
  );
  const [returnFeeChanged, setReturnFeeChanged] = useState(false);
  /** The return can no longer be cancelled in the app: call the office. */
  const [returnProblem, setReturnProblem] = useState('');
  /** The second reload after cancelling (refund lines come a moment later). */
  const refundReloadRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (refundReloadRef.current) {
        clearTimeout(refundReloadRef.current);
      }
    },
    [],
  );

  const load = useCallback(async () => {
    try {
      setTrip(await fetchTrip(tripId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load the trip.');
    }
  }, [fetchTrip, tripId]);

  useEffect(() => {
    load();
  }, [load]);

  // Quiet reload (no error card): the chauffeur and the status change by themselves.
  const refresh = useCallback(async () => {
    try {
      setTrip(await fetchTrip(tripId));
    } catch {
      // Keep what is on screen; the next refresh tries again.
    }
  }, [fetchTrip, tripId]);

  const isOngoing =
    trip !== null &&
    !CLOSED.includes(trip.status) &&
    trip.trips.some(leg => !isLegFinished(leg.status));

  // Every 30 s while a ride is not finished, and when the app comes back.
  useEffect(() => {
    if (!isOngoing) {
      return;
    }
    const timer = setInterval(refresh, REFRESH_MS);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [isOngoing, refresh]);

  // A push about this booking (chauffeur on the way, arrived …): reload now.
  const bookingUpdate = usePushStore(state => state.bookingUpdate);
  useEffect(() => {
    if (bookingUpdate && bookingUpdate.bookingId === tripId) {
      refresh();
    }
  }, [bookingUpdate, tripId, refresh]);

  // A tapped chat or "trip finished" push: open the chat or the rating
  // of that leg once this trip is on screen.
  const tripAction = usePushStore(state => state.tripAction);
  useEffect(() => {
    if (!trip || !tripAction || tripAction.bookingId !== trip.id) {
      return;
    }
    usePushStore.getState().clearTripAction();
    const target =
      trip.trips.find(item => item.id === tripAction.tripId) ??
      currentLeg(trip.trips);
    if (!target) {
      return;
    }
    if (tripAction.kind === 'chat') {
      if (target.chat && (target.chat.open || target.chat.messages > 0)) {
        setChatLegId(target.id);
      }
    } else if (target.canRate) {
      setRateLegId(target.id);
    }
  }, [trip, tripAction]);

  const handleCloseChat = () => {
    setChatLegId(null);
    // The unread badge on the button goes away.
    refresh();
  };

  const handleRetry = () => {
    setError('');
    load();
  };

  const officeText = (message: string) =>
    supportPhone
      ? `${message} Please call the office at ${supportPhone}.`
      : message;

  /** After a failed button (the trip is already reloaded). */
  const showFailure = (code: string | null, message: string) => {
    switch (code) {
      case 'booking_status_changed':
        setNotice(
          'The office updated your trip meanwhile. Please check it again.',
        );
        break;
      case 'price_changed':
        setNotice('The price has changed. Please check the new price.');
        break;
      case 'trip_started':
        setError(officeText(message));
        break;
      default:
        setError(message);
    }
  };

  // The refund lines are filled in a moment after a cancel.
  const reloadForRefund = () => {
    if (refundReloadRef.current) {
      clearTimeout(refundReloadRef.current);
    }
    refundReloadRef.current = setTimeout(() => {
      refundReloadRef.current = null;
      load();
    }, 3000);
  };

  // Round trip, first leg started: the return fee is reloaded before asking.
  const handleAskCancelReturn = async () => {
    setIsWorking(true);
    setError('');
    setNotice('');
    setReturnProblem('');
    setReturnFeeChanged(false);
    setReturnFeeOverride(null);
    setReturnReason('');
    await load();
    setIsWorking(false);
    setIsReturnOpen(true);
  };

  // Sends the fee the customer saw (POST …/cancel-return).
  const handleCancelReturn = async () => {
    setIsReturnOpen(false);
    setIsWorking(true);
    setError('');
    setNotice('');
    const result = await cancelReturn(
      tripId,
      returnFee,
      textOrNull(returnReason),
    );
    if (result.ok) {
      setTrip(result.booking);
      setIsWorking(false);
      reloadForRefund();
      return;
    }
    await load();
    setIsWorking(false);
    switch (result.code) {
      case 'fee_changed':
        setReturnFeeOverride(result.fee);
        setReturnFeeChanged(true);
        setIsReturnOpen(true);
        break;
      case 'trip_started':
        setReturnProblem(
          'Your return trip has already started. Please call the office.',
        );
        break;
      case 'return_cancel_off':
        setReturnProblem('Please call the office to cancel the return trip.');
        break;
      case 'return_already_cancelled':
        setNotice('Your return trip is already cancelled.');
        break;
      case 'first_leg_not_started':
        setNotice(
          'Your trip has not started yet. Use "Cancel trip" to cancel it.',
        );
        break;
      default:
        showFailure(result.code, result.message);
    }
  };

  // The office may have changed the trip meanwhile, so the fee is reloaded
  // before the customer is asked to agree to it.
  const handleAskCancel = async () => {
    setIsWorking(true);
    setError('');
    setNotice('');
    setFeeChanged(false);
    await load();
    setIsWorking(false);
    setIsCancelOpen(true);
  };

  // Sends the fee the customer saw. If the office changed it meanwhile
  // (409 fee_changed), the trip is reloaded and the sheet asks again.
  const handleCancel = async () => {
    setIsCancelOpen(false);
    setIsWorking(true);
    setError('');
    setNotice('');
    const result = await cancelTrip(tripId, fee);
    await load();
    setIsWorking(false);
    if (result.ok) {
      reloadForRefund();
      return;
    }
    if (result.code === 'fee_changed') {
      setFeeChanged(true);
      setIsCancelOpen(true);
      return;
    }
    showFailure(result.code, result.message);
  };

  const run = async (
    action: Promise<
      { ok: true } | { ok: false; code: string | null; message: string }
    >,
  ) => {
    setIsWorking(true);
    setError('');
    setNotice('');
    const result = await action;
    await load();
    if (!result.ok) {
      showFailure(result.code, result.message);
    }
    setIsWorking(false);
  };

  const legOf = (number: number) =>
    trip?.trips.find(item => item.leg === number) ??
    (number === 1 ? trip?.trips[0] ?? null : null);
  const thereLeg = legOf(1);
  const returnLeg = trip?.type === 'round_trip' ? legOf(2) : null;
  const editFlight = isAirportLeg(thereLeg) && !isLegFinished(thereLeg!.status);
  const editReturnFlight =
    isAirportLeg(returnLeg) && !isLegFinished(returnLeg!.status);

  // The sign belongs to Meet & Greet (older trips may have one without it).
  const editNameSign = Boolean(trip?.meetGreet || trip?.nameSign);

  const handleOpenDetails = () => {
    if (!trip) {
      return;
    }
    setDetailsError('');
    setDetailsCall(false);
    setDetails({
      flight: thereLeg?.flight?.number ?? '',
      airline: thereLeg?.flight?.airline ?? '',
      returnFlight: returnLeg?.flight?.number ?? '',
      returnAirline: returnLeg?.flight?.airline ?? '',
      nameSign: trip.nameSign ?? '',
      notes: trip.notes ?? '',
    });
  };

  const updateForm = (patch: Partial<DetailsForm>) => {
    setDetails(current => (current ? { ...current, ...patch } : current));
    setDetailsError('');
  };

  // PATCH …/details with only what changed; it never changes the price.
  const handleSaveDetails = async () => {
    if (!trip || !details) {
      return;
    }
    const isBad = (airline: string, number: string) =>
      number.trim() !== '' && !isFlightNumber(airline, number);
    if (
      (editFlight && isBad(details.airline, details.flight)) ||
      (editReturnFlight && isBad(details.returnAirline, details.returnFlight))
    ) {
      setDetailsError(
        'Choose the airline and enter the flight number, like AC 123.',
      );
      return;
    }
    // An airport pickup needs its flight: it can change, not disappear.
    if (
      (editFlight && thereLeg?.flight && !details.flight.trim()) ||
      (editReturnFlight && returnLeg?.flight && !details.returnFlight.trim())
    ) {
      setDetailsError('An airport pickup needs a flight number.');
      return;
    }
    if (trip.meetGreet && !details.nameSign.trim()) {
      setDetailsError('Meet & Greet needs a name for the sign.');
      return;
    }
    const patch: BookingDetailsPatch = {};
    if (textOrNull(details.notes) !== (trip.notes ?? null)) {
      patch.notes = textOrNull(details.notes);
    }
    if (textOrNull(details.nameSign) !== (trip.nameSign ?? null)) {
      patch.nameSign = textOrNull(details.nameSign);
    }
    const flight = flightValue(details.flight, details.airline);
    if (editFlight && !sameFlight(flight, thereLeg?.flight)) {
      patch.flight = flight;
    }
    const returnFlight = flightValue(
      details.returnFlight,
      details.returnAirline,
    );
    if (editReturnFlight && !sameFlight(returnFlight, returnLeg?.flight)) {
      patch.returnFlight = returnFlight;
    }
    if (Object.keys(patch).length === 0) {
      setDetails(null);
      return;
    }
    setIsSavingDetails(true);
    setDetailsError('');
    setDetailsCall(false);
    const result = await updateDetails(trip.id, patch);
    setIsSavingDetails(false);
    if (result.ok) {
      setTrip(result.booking);
      setDetails(null);
      setNotice('');
      return;
    }
    if (result.code === 'booking_status_changed') {
      setDetails(null);
      await load();
      setNotice(
        'The office updated your trip meanwhile. Please check it again.',
      );
      return;
    }
    if (result.code === 'trip_started') {
      setDetailsError('Your trip has already started. Please call the office.');
      setDetailsCall(Boolean(supportPhone));
      return;
    }
    setDetailsError(result.message);
  };

  const handleChangeTrip = () => {
    if (!trip || !onChangeTrip) {
      return;
    }
    setError('');
    setNotice('');
    onChangeTrip(trip, updated => {
      setTrip(updated);
      // A different price waits for the office (shown in its own card).
      if (!updated.change?.waitingForOffice) {
        setNotice('');
      }
    });
  };

  // "Never mind": take back the change the office has not decided yet.
  const handleWithdrawChange = async () => {
    if (!trip) {
      return;
    }
    setIsWorking(true);
    setError('');
    setNotice('');
    const result = await withdrawChange(trip.id);
    if (result.ok) {
      setTrip(result.booking);
    } else {
      await load();
      if (result.code === 'not_found') {
        setNotice('The office has already decided on your change.');
      } else {
        showFailure(result.code, result.message);
      }
    }
    setIsWorking(false);
  };

  const callOffice = () =>
    Linking.openURL(`tel:${supportPhone.replace(/[^+\d]/g, '')}`).catch(
      () => {},
    );

  const chatLeg: Trip | null =
    trip?.trips.find(item => item.id === chatLegId) ?? null;
  const rateLeg: Trip | null =
    trip?.trips.find(item => item.id === rateLegId) ?? null;
  const fee = trip?.cancellation.fee ?? 0;
  const returnTrip = trip?.returnTrip ?? null;
  const returnFee = returnFeeOverride ?? returnTrip?.fee ?? 0;
  const returnCancelled = trip?.returnCancelled ?? null;
  // The card lines of the normal cancel; the return never holds or charges.
  const returnMoney: CancelMoney | null = returnTrip?.money
    ? { ...returnTrip.money, held: 0, release: 0, charge: 0 }
    : null;
  const bookingClosed =
    trip?.status === 'cancelled' || trip?.status === 'declined';
  // The car that comes is shown on the ride's card, with its type and photo.
  const cars = bookingClosed
    ? []
    : (trip?.trips ?? []).flatMap(item =>
        item.chauffeur && item.car ? [item.car] : [],
      );
  const carShown = cars.length > 0;
  const carHasPhoto = cars.some(
    car => car.photosOf !== 'none' && Boolean(car.photos?.length),
  );
  const payChauffeur = !bookingClosed ? trip?.payChauffeur ?? null : null;
  // Still to pay or add a card: that button comes first.
  const cardActionOpen = Boolean(trip?.payment?.action);
  // The code of the leg being driven (a round trip has one per leg).
  const leg = trip ? currentLeg(trip.trips) : null;
  const pickupCode = !bookingClosed ? leg?.pickupCode ?? null : null;
  // Newest first; event types the app does not know are left out.
  const activity = (trip?.timeline ?? [])
    .map((event, index) => ({
      key: `${event.type}-${event.at}-${index}`,
      at: event.at,
      text: timelineText(event, currency, timezone),
    }))
    .filter((item): item is { key: string; at: string; text: string } =>
      Boolean(item.text),
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader
        title={trip?.number ?? 'Trip'}
        eyebrow={trip ? TRIP_TYPE_LABELS[trip.type] : undefined}
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {error ? <ErrorCard message={error} onAction={handleRetry} /> : null}
        {notice ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}
        {!trip && !error ? (
          <>
            <Skeleton style={styles.skeletonTall} />
            <Skeleton style={styles.skeletonShort} />
          </>
        ) : null}

        {trip ? (
          <EnterView fromY={18} style={styles.sections}>
            <View style={styles.hero}>
              <Text style={styles.heroStatus}>
                {STATUS_LABELS[trip.status].toUpperCase()}
              </Text>
              <Text style={styles.heroDate}>
                {formatDateTime(trip.pickupAt, timezone)}
              </Text>
              {trip.cancelled ? (
                <Text style={styles.heroNote}>
                  {trip.cancelled.reason ? `${trip.cancelled.reason} · ` : ''}
                  Cancellation fee {formatMoney(trip.cancelled.fee)}
                </Text>
              ) : null}
            </View>

            {returnCancelled ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>
                  Return trip cancelled
                  {returnCancelled.by === 'office' ? ' by the office' : ''} · −
                  {formatMoney(returnCancelled.part)} · fee{' '}
                  {formatMoney(returnCancelled.fee)}
                </Text>
              </View>
            ) : null}

            {pickupCode ? <PickupCodeCard code={pickupCode} /> : null}

            {trip.trips.map(item => (
              <React.Fragment key={item.id}>
                <TripLegCard
                  bookingId={trip.id}
                  trip={item}
                  vehicleName={trip.vehicle.name}
                  showDate={trip.trips.length > 1}
                  bookingClosed={bookingClosed}
                  timezone={timezone}
                  onReload={refresh}
                  onOpenChat={chosen => setChatLegId(chosen.id)}
                />
                <TripRatingCard
                  bookingId={trip.id}
                  trip={item}
                  onReload={refresh}
                />
              </React.Fragment>
            ))}

            {!cardActionOpen ? (
              <PayChauffeurCard payChauffeur={payChauffeur} />
            ) : null}

            <View style={styles.card}>
              {/* One picture only: the car that comes, once it is known. */}
              {carHasPhoto ? null : <VehiclePhotos vehicle={trip.vehicle} />}
              {carShown ? null : (
                <Text style={styles.vehicle}>{trip.vehicle.name}</Text>
              )}
              <Text style={styles.meta}>
                {trip.passengers} passengers · {trip.suitcases} suitcases ·{' '}
                {trip.carryOns} carry-ons
                {trip.hours ? ` · ${trip.hours} hours` : ''}
              </Text>
            </View>

            <View style={styles.card}>
              {trip.price ? (
                <>
                  {trip.price.lines.map((line, index) => (
                    <View key={`${line.code}-${index}`} style={styles.row}>
                      <Text
                        style={[
                          styles.rowText,
                          isDiscountLine(line) && styles.discount,
                        ]}
                      >
                        {line.label}
                      </Text>
                      <Text
                        style={[
                          styles.rowText,
                          isDiscountLine(line) && styles.discount,
                        ]}
                      >
                        {formatMoney(line.amount)}
                      </Text>
                    </View>
                  ))}
                  <View style={[styles.row, styles.totalRow]}>
                    <Text style={styles.total}>Total ({currency})</Text>
                    <Text style={styles.total}>
                      {formatMoney(trip.price.total)}
                    </Text>
                  </View>
                  {returnCancelled ? (
                    <>
                      <View style={styles.row}>
                        <Text style={[styles.rowText, styles.discount]}>
                          Return trip cancelled
                        </Text>
                        <Text style={[styles.rowText, styles.discount]}>
                          −{formatMoney(returnCancelled.part)}
                        </Text>
                      </View>
                      <View style={styles.row}>
                        <Text style={styles.rowText}>Cancellation fee</Text>
                        <Text style={styles.rowText}>
                          {formatMoney(returnCancelled.fee)}
                        </Text>
                      </View>
                      {typeof trip.due === 'number' ? (
                        <View style={[styles.row, styles.totalRow]}>
                          <Text style={styles.total}>You pay ({currency})</Text>
                          <Text style={styles.total}>
                            {formatMoney(trip.due)}
                          </Text>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : (
                <Text style={styles.rowText}>Price on request</Text>
              )}
              {trip.promo ? <BookingPromoRow promo={trip.promo} /> : null}
              {trip.payment ? null : (
                <Text style={styles.meta}>{paymentMethodText(trip)}</Text>
              )}
            </View>

            <PaymentCard
              booking={trip}
              onBookingChange={setTrip}
              onReload={load}
            />

            {cardActionOpen ? (
              <PayChauffeurCard payChauffeur={payChauffeur} />
            ) : null}

            <RefundStatusCard
              payment={trip.payment}
              currency={currency}
              timezone={timezone}
            />

            {trip.change?.waitingForOffice ? (
              <View style={styles.pending}>
                <Text style={styles.label}>CHANGE ASKED</Text>
                <Text style={styles.pendingTitle}>
                  The office will confirm your change
                </Text>
                <Text style={styles.meta}>
                  {typeof trip.change.waitingForOffice.newTotal === 'number'
                    ? `New price ${formatMoney(
                        trip.change.waitingForOffice.newTotal,
                      )} ${currency}. `
                    : ''}
                  Your trip stays as it is until then.
                </Text>
                <Button
                  variant="secondary"
                  size="sm"
                  style={styles.pendingButton}
                  label="Never mind"
                  onPress={handleWithdrawChange}
                  disabled={isWorking}
                />
              </View>
            ) : null}

            {!CLOSED.includes(trip.status) &&
            trip.trips.some(item => !isLegFinished(item.status)) ? (
              <Button
                variant="secondary"
                fullWidth
                label={
                  editFlight || editReturnFlight
                    ? editNameSign
                      ? 'Edit flight, name sign or note'
                      : 'Edit flight or note'
                    : editNameSign
                    ? 'Edit name sign or note'
                    : 'Edit note'
                }
                onPress={handleOpenDetails}
                disabled={isWorking}
              />
            ) : null}
            {onChangeTrip &&
            trip.change?.allowed &&
            !trip.change.waitingForOffice ? (
              <Button
                variant="secondary"
                fullWidth
                label="Change trip"
                onPress={handleChangeTrip}
                disabled={isWorking}
              />
            ) : null}
            {onBookAgain && CLOSED.includes(trip.status) ? (
              <Button
                fullWidth
                label="Book again"
                onPress={() => onBookAgain(trip)}
              />
            ) : null}

            {returnTrip?.allowed && !returnProblem ? (
              <Button
                variant="secondary"
                size="sm"
                style={styles.returnButton}
                label="Cancel return trip"
                onPress={handleAskCancelReturn}
                disabled={isWorking}
              />
            ) : (returnTrip && !returnCancelled) || returnProblem ? (
              <View style={styles.card}>
                <Text style={styles.rowText}>
                  {returnProblem ||
                    'To cancel the return trip, call the office.'}
                </Text>
                {supportPhone ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    style={styles.returnCall}
                    label={`Call ${supportPhone}`}
                    onPress={callOffice}
                  />
                ) : null}
              </View>
            ) : null}

            {trip.status === 'awaiting_customer' && trip.price ? (
              // Decline (cancel) + Accept side by side, half width each.
              <ButtonRow>
                {trip.cancellation.allowed ? (
                  <Button
                    variant="danger"
                    fullWidth
                    label="Cancel trip"
                    onPress={handleAskCancel}
                    disabled={isWorking}
                  />
                ) : null}
                <Button
                  fullWidth
                  label={`Accept ${formatMoney(trip.price.total)}`}
                  loading={isWorking}
                  onPress={() => run(acceptPrice(trip.id, trip.price!.total))}
                />
              </ButtonRow>
            ) : trip.cancellation.allowed ? (
              <Button
                variant="danger"
                fullWidth
                label="Cancel trip"
                onPress={handleAskCancel}
                disabled={isWorking}
              />
            ) : null}
            {activity.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.label}>ACTIVITY</Text>
                {activity.map(item => (
                  <View key={item.key} style={styles.event}>
                    <View style={styles.eventDot} />
                    <View style={styles.flex}>
                      <Text style={styles.eventText}>{item.text}</Text>
                      <Text style={styles.eventTime}>
                        {formatDateTime(item.at, timezone)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
            {supportPhone ? (
              <Button
                variant="text"
                size="sm"
                style={styles.call}
                label={`Need help? Call ${supportPhone}`}
                onPress={callOffice}
              />
            ) : null}
          </EnterView>
        ) : null}
      </ScrollView>

      <BottomSheet
        scroll
        visible={isCancelOpen && Boolean(trip)}
        onBack={() => setIsCancelOpen(false)}
      >
        <Text style={styles.sheetTitle}>
          {fee > 0
            ? `Cancelling costs ${formatMoney(fee)} ${currency}`
            : 'Cancel for free?'}
        </Text>
        {feeChanged ? (
          <Text style={styles.feeChanged}>
            The cancellation fee has changed. Please check it again.
          </Text>
        ) : null}
        <Text style={styles.sheetText}>
          Your trip {trip?.number} will be cancelled. This cannot be undone.
        </Text>
        <CancelMoneyInfo
          money={trip?.cancellation.money}
          currency={currency}
          timezone={timezone}
        />
        <ButtonRow style={styles.sheetButton}>
          <Button
            variant="secondary"
            fullWidth
            label="Keep my trip"
            onPress={() => setIsCancelOpen(false)}
          />
          <Button
            variant="danger"
            fullWidth
            label="Cancel trip"
            onPress={handleCancel}
          />
        </ButtonRow>
      </BottomSheet>

      <BottomSheet
        visible={isReturnOpen && Boolean(returnTrip?.allowed)}
        onBack={() => setIsReturnOpen(false)}
      >
        {returnTrip ? (
          <ScrollView
            style={{
              // The sheet grows with its content, up to the screen's safe area.
              maxHeight:
                windowHeight - insets.top - insets.bottom - 80 - keyboard,
              marginBottom: keyboard,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sheetTitle}>Cancel the return trip?</Text>
            {returnFeeChanged ? (
              <Text style={styles.feeChanged}>
                The cancellation fee has changed. Please check it again.
              </Text>
            ) : null}
            <View style={styles.returnLines}>
              <Text style={styles.returnLine}>
                You will not pay the return trip: −
                {formatMoney(returnTrip.part)}
              </Text>
              {returnFee > 0 ? (
                <Text style={styles.returnLine}>
                  Cancellation fee: {formatMoney(returnFee)}
                </Text>
              ) : (
                <>
                  <Text style={styles.returnLine}>Free to cancel</Text>
                  {returnTrip.freeUntil ? (
                    <Text style={styles.meta}>
                      Free until{' '}
                      {formatDateTime(returnTrip.freeUntil, timezone)}
                    </Text>
                  ) : null}
                </>
              )}
            </View>
            <CancelMoneyInfo
              money={returnMoney}
              currency={currency}
              timezone={timezone}
            />
            <Field
              label="Reason (optional)"
              value={returnReason}
              onChangeText={setReturnReason}
              placeholder="Why are you cancelling?"
              multiline
              maxLength={255}
            />
            <ButtonRow style={styles.sheetButton}>
              <Button
                variant="secondary"
                fullWidth
                label="Keep it"
                onPress={() => setIsReturnOpen(false)}
              />
              <Button
                variant="danger"
                fullWidth
                label="Cancel return trip"
                onPress={handleCancelReturn}
              />
            </ButtonRow>
          </ScrollView>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={details !== null && Boolean(trip)}
        onBack={() => !isSavingDetails && setDetails(null)}
      >
        {details ? (
          <ScrollView
            style={{
              // The sheet grows with its content, up to the screen's safe area.
              maxHeight:
                windowHeight - insets.top - insets.bottom - 80 - keyboard,
              marginBottom: keyboard,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sheetTitle}>Edit details</Text>
            <Text style={styles.sheetHint}>These never change the price.</Text>
            {editFlight ? (
              <FlightFields
                required
                airline={details.airline}
                number={details.flight}
                onChange={({
                  airline = details.airline,
                  number = details.flight,
                }) => updateForm({ airline, flight: number })}
              />
            ) : null}
            {editReturnFlight ? (
              <FlightFields
                prefix="Return"
                required
                airline={details.returnAirline}
                number={details.returnFlight}
                onChange={({
                  airline = details.returnAirline,
                  number = details.returnFlight,
                }) =>
                  updateForm({ returnAirline: airline, returnFlight: number })
                }
              />
            ) : null}
            {editNameSign ? (
              <Field
                label="Name on the sign"
                value={details.nameSign}
                onChangeText={nameSign => updateForm({ nameSign })}
                placeholder="Who are we meeting?"
                maxLength={120}
              />
            ) : null}
            <Field
              label="Note for your chauffeur"
              value={details.notes}
              onChangeText={notes => updateForm({ notes })}
              placeholder="Gate code, special requests…"
              multiline
              maxLength={1000}
            />
            {detailsError ? (
              <Text style={styles.feeChanged}>{detailsError}</Text>
            ) : null}
            {detailsCall ? (
              <Button
                variant="text"
                size="sm"
                style={styles.call}
                label={`Call ${supportPhone}`}
                onPress={callOffice}
              />
            ) : null}
            <Button
              fullWidth
              label="Save"
              loading={isSavingDetails}
              onPress={handleSaveDetails}
              style={styles.sheetButton}
            />
          </ScrollView>
        ) : null}
      </BottomSheet>

      <BottomSheet
        scroll
        visible={rateLeg !== null}
        onBack={() => setRateLegId(null)}
      >
        {trip && rateLeg ? (
          <RatingSheetBody
            bookingId={trip.id}
            trip={rateLeg}
            onDone={() => setRateLegId(null)}
            onReload={refresh}
          />
        ) : null}
      </BottomSheet>

      <PageTransition visible={chatLeg !== null} onBack={handleCloseChat}>
        {trip && chatLeg ? (
          <TripChatScreen
            bookingId={trip.id}
            tripId={chatLeg.id}
            title={chatLeg.chauffeur?.name}
            eyebrow={
              trip.trips.length > 1 && chatLeg.leg === 2
                ? `${trip.number} · Return`
                : trip.number
            }
            onBack={handleCloseChat}
          />
        ) : null}
      </PageTransition>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  // Wide screens: a centred 480 column (+ the side padding).
  content: {
    padding: 18,
    gap: 14,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  sections: { gap: 14 },
  skeletonTall: { height: 190, borderRadius: 20 },
  skeletonShort: { height: 120, borderRadius: 20 },
  hero: {
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 22,
    padding: 20,
  },
  heroStatus: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.brandDark,
    marginBottom: 6,
  },
  heroDate: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  heroNote: { fontSize: 13.5, color: COLORS.muted, marginTop: 8 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 3,
  },
  value: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 10,
  },
  vehicle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 12,
  },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  rowText: { flexShrink: 1, fontSize: 14, color: COLORS.text },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    marginTop: 8,
    paddingTop: 12,
  },
  total: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  discount: { color: COLORS.success, fontWeight: '600' },

  notice: {
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 16,
    padding: 14,
  },
  noticeText: { fontSize: 14, lineHeight: 20, color: COLORS.ink },
  pending: {
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 20,
    padding: 16,
  },
  pendingTitle: { fontSize: 16, fontWeight: '700', color: COLORS.ink },
  pendingButton: { marginTop: 10 },
  sheetHint: {
    fontSize: 13.5,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 8,
  },
  sheetButton: { marginTop: 16 },
  returnButton: { alignSelf: 'center' },
  returnCall: { alignSelf: 'flex-start', marginTop: 10 },
  returnLines: { gap: 4, marginTop: 10, marginBottom: 12 },
  returnLine: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  call: { alignSelf: 'center' },
  flex: { flex: 1 },
  event: { flexDirection: 'row', gap: 12, paddingTop: 10 },
  eventDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
    backgroundColor: COLORS.gold,
  },
  eventText: { fontSize: 14.5, fontWeight: '600', color: COLORS.ink },
  eventTime: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  sheetTitle: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  feeChanged: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.error,
    marginTop: 8,
  },
  sheetText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.muted,
    marginTop: 6,
    marginBottom: 20,
  },
});

export default JourneyDetailScreen;
