/**
 * Booking in steps, one screen each (see /docs/customer, section 10):
 * 1 Where · 2 When · 3 Who → quote · 4 Vehicle · 5 Flight (airport pickups
 * only) · 6 Extras · 7 Review → book, then the card payment or "done".
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMoney } from '../api';
import {
  Booking,
  Quote,
  QuoteRequest,
  TripType,
  useAppConfigStore,
  useAuthStore,
  useBookingStore,
  useCompanyStore,
  useProfileStore,
  useVehiclesStore,
  Vehicle,
} from '../store';
import { quoteKeyOf, QuoteResult } from '../store/useBookingStore';
import type { CreateBookingRequest } from '../store/useBookingStore';
import { useLastAirlineStore } from '../store/useLastAirlineStore';
import { TripBooking, useTripsStore } from '../store/useTripsStore';
import BookingReview, { contactNeeded } from './BookingReview';
import BookingSuccess from './BookingSuccess';
import ChangeReview from './booking/ChangeReview';
import { draftFromBooking } from './booking/fromBooking';
import { usePaymentChoices } from './booking/paymentChoices';
import {
  ALL_TRIP_TYPES,
  buildQuoteRequest,
  Draft,
  isSelectable,
  quoteErrorStep,
  SEARCHED_AIRPORT,
  SEATS,
  STEP_TITLES,
  StepKey,
  TripSummary,
} from './booking/shared';
import StepExtras from './booking/StepExtras';
import StepFlight from './booking/StepFlight';
import { fullFlightNumber } from './booking/airlines';
import {
  flightNeeds,
  flightProblem,
  meetGreetKind,
  notesWithFlights,
  signProblem,
  wantsMeetGreet,
  withMeetGreetFee,
} from './booking/flights';
import StepVehicle from './booking/StepVehicle';
import StepWhen, {
  DateField,
  minimumFor,
  whenNotes,
  whenProblem,
} from './booking/StepWhen';
import {
  Clock,
  clockOf,
  cityOf,
  dayOfInstant,
  isTimeAllowed,
  limitsOf,
  shortDate,
  toIso,
  uses24HourClock,
} from './booking/dateTime';
import DateSheet from './booking/DateSheet';
import TimeSheet from './booking/TimeSheet';
import StepWhere, { PlaceTarget, whereProblem } from './booking/StepWhere';
import { Recede, useSpring } from './motion';
import { BookingPayStep } from './payments';
import PlaceSearchScreen, { PickedPlace } from './PlaceSearchScreen';
import {
  BottomSheet,
  COLORS,
  EnterView,
  PageHeader,
  PageTransition,
  useBackHandler,
} from './ui';
import VehicleDetailScreen from './VehicleDetailScreen';

type BookingScreenProps = {
  initialDestination?: string;
  initialTripType?: TripType;
  /** From a journey card: only these trip types (the first is chosen). */
  allowedTripTypes?: TripType[];
  /** From a journey card: step 1 starts with "Which airport?". */
  startAtAirport?: boolean;
  /** Selected on the vehicle step when it fits the trip. */
  preferredVehicleId?: string;
  /** From "Use" on a promotion: sent with the quotes from the start. */
  initialPromoCode?: string;
  onBack: () => void;
  onOpenLogin: () => void;
  onViewJourneys: () => void;
  /** After a card booking: the trip screen shows the payment. */
  onOpenTrip: (bookingId: string) => void;
  /**
   * "Change trip" (guide 11e): the steps start filled from this booking,
   * its trip type cannot change, and the last step confirms the change.
   */
  changeOf?: TripBooking;
  /** The booking after POST …/change (or reloaded after a 409). */
  onChanged?: (booking: TripBooking) => void;
  /** "Book again" (guide 11f): filled from this trip, the date left empty. */
  bookAgainOf?: TripBooking;
};

type Screen = StepKey | 'pay' | 'done';

/** The date or time sheet of step 2 (message: pickup_in_past from the API). */
type PickerSheet = {
  kind: 'date' | 'time';
  field: DateField;
  message?: string;
};

/** Where the time wheels start when no time is chosen yet. */
const DEFAULT_CLOCK: Clock = { hour: 10, minute: 0 };

/** On these steps the price follows every change by itself. */
const PRICED_STEPS: Screen[] = ['vehicle', 'flight', 'extras', 'review'];
const REPRICE_DELAY_MS = 450;

const ProgressBar = ({ done }: { done: boolean }) => {
  const scaleX = useSpring(done);
  return (
    <View style={styles.progressBar}>
      <Animated.View
        style={[styles.progressBarDone, { transform: [{ scaleX }] }]}
      />
    </View>
  );
};

const isExpired = (quote: Quote) =>
  new Date(quote.expiresAt).getTime() <= Date.now();

const placeTitle = (target: PlaceTarget) =>
  target.kind === 'pickup'
    ? 'Pickup location'
    : target.kind === 'dropoff'
    ? 'Drop-off location'
    : target.kind === 'airport'
    ? 'Search airport'
    : 'Stop on the way';

const BookingScreen = ({
  initialDestination = '',
  initialTripType = 'one_way',
  allowedTripTypes,
  startAtAirport = false,
  preferredVehicleId,
  initialPromoCode,
  onBack,
  onOpenLogin,
  onViewJourneys,
  onOpenTrip,
  changeOf,
  onChanged,
  bookAgainOf,
}: BookingScreenProps) => {
  const changeMode = changeOf !== undefined;
  const insets = useSafeAreaInsets();
  const config = useAppConfigStore(state => state.config);
  const rawConfig = useAppConfigStore(state => state.rawConfig);
  const fetchAppConfig = useAppConfigStore(state => state.fetchAppConfig);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const loadAccount = useAuthStore(state => state.loadAccount);
  const lastAirline = useLastAirlineStore(state => state.airline);
  const rememberAirline = useLastAirlineStore(state => state.remember);
  const fetchVehicles = useVehiclesStore(state => state.fetchVehicles);
  const fetchPlaces = useBookingStore(state => state.fetchPlaces);
  const fetchAirports = useBookingStore(state => state.fetchAirports);
  const airports = useBookingStore(state => state.airports);
  const isLoadingAirports = useBookingStore(state => state.isLoadingAirports);
  const airportsError = useBookingStore(state => state.airportsError);
  const savedAddresses = useBookingStore(state => state.savedAddresses);
  const quote = useBookingStore(state => state.quote);
  const quoteKey = useBookingStore(state => state.quoteKey);
  const isQuoting = useBookingStore(state => state.isQuoting);
  const requestQuote = useBookingStore(state => state.requestQuote);
  const clearQuote = useBookingStore(state => state.clearQuote);
  const createBooking = useBookingStore(state => state.createBooking);
  const changeTrip = useTripsStore(state => state.changeTrip);
  const fetchTrip = useTripsStore(state => state.fetchTrip);
  const fetchPreferences = useProfileStore(state => state.fetchPreferences);
  const fetchCompany = useCompanyStore(state => state.fetchCompany);
  const payment = usePaymentChoices();

  const { timezone, currency } = config;
  const rules = config.booking;

  const tripTypes = useMemo(() => {
    // One way ↔ round trip ↔ hourly cannot be changed (type_cannot_change).
    if (changeOf) {
      return [changeOf.type];
    }
    const allowed = ALL_TRIP_TYPES.filter(type =>
      (allowedTripTypes ?? []).includes(type),
    );
    // Keep the journey card's order: its first type is chosen.
    const ordered = (allowedTripTypes ?? []).filter(
      (type, index, list) =>
        allowed.includes(type) && list.indexOf(type) === index,
    );
    return ordered.length > 0 ? ordered : ALL_TRIP_TYPES;
  }, [allowedTripTypes, changeOf]);

  const [draft, setDraft] = useState<Draft>(() => {
    const base: Draft = {
      tripType:
        allowedTripTypes && allowedTripTypes.length > 0
          ? tripTypes[0]
          : tripTypes.includes(initialTripType)
          ? initialTripType
          : tripTypes[0],
      airportCode: null,
      airportDirection: 'from',
      pickup: null,
      dropoff: null,
      stops: [],
      pickupAt: null,
      returnAt: null,
      hours: rules.hourlyMinimumHours,
      passengers: 1,
      suitcases: 0,
      carryOns: 0,
      seats: { infant: 0, toddler: 0, booster: 0 },
      meetGreet: false,
      meetGreetRequest: false,
      gratuity:
        rules.gratuityDefaultBps > 0
          ? { kind: 'bps', bps: rules.gratuityDefaultBps }
          : { kind: 'none' },
      customTip: '',
      flight: '',
      airline: lastAirline,
      returnFlight: '',
      departureFlight: '',
      departureAirline: lastAirline,
      returnAirline: lastAirline,
      nameSign: '',
      notes: '',
      forSomeoneElse: false,
      contact: { name: '', phone: '', email: '' },
      paymentMethod: null,
      companyRef: '',
      acceptTerms: false,
    };
    if (changeOf) {
      return draftFromBooking(base, changeOf, 'change');
    }
    return bookAgainOf ? draftFromBooking(base, bookAgainOf, 'again') : base;
  });
  const [step, setStep] = useState<Screen>('where');
  const [isForward, setIsForward] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<StepKey, string>>>({});
  const [placeSearch, setPlaceSearch] = useState<{
    target: PlaceTarget;
    query: string;
  } | null>(null);
  const [sheet, setSheet] = useState<PickerSheet | null>(null);
  /** A day chosen before its time (the draft only holds full times). */
  const [pendingDays, setPendingDays] = useState<
    Record<DateField, number | null>
  >({ pickupAt: null, returnAt: null });
  const h24 = useMemo(uses24HourClock, []);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    preferredVehicleId ??
      changeOf?.vehicle.id ??
      bookAgainOf?.vehicle.id ??
      null,
  );
  /**
   * Promo code sent with every quote while it works (null = none). A change
   * keeps the booking's code, or its discount would be dropped.
   */
  const [promoCode, setPromoCode] = useState<string | null>(
    initialPromoCode?.trim() || changeOf?.promo?.code || null,
  );
  const [isChanging, setIsChanging] = useState(false);
  /** too_late_to_change / trip_started: the office phone under the error. */
  const [callOffice, setCallOffice] = useState<string | null>(null);
  const [promoError, setPromoError] = useState('');
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  /** The request whose quote failed: not asked again by itself. */
  const [failedKey, setFailedKey] = useState<string | null>(null);
  /** The customer picked a way to pay (else it follows their default). */
  const paymentChosen = useRef(false);

  const request = buildQuoteRequest(draft, promoCode);
  const requestKey = request ? quoteKeyOf(request) : null;
  const isFresh = quote !== null && quoteKey === requestKey;
  const airportPickup = Boolean(quote?.airport?.pickup);
  const returnPickup = Boolean(quote?.airport?.returnPickup);
  // Changing a trip: the flight step only holds Meet & Greet, and only when
  // the trip was booked with it (flight and
  // name sign are edited with "Edit details" on the trip screen).
  const needs = flightNeeds(draft, quote?.airport);
  const greetKind = meetGreetKind(needs, quote?.airport);
  const hasFlightStep = changeMode
    ? airportPickup && Boolean(changeOf?.meetGreet)
    : Boolean(needs.arrival || needs.returnArrival || needs.departure);
  const steps: StepKey[] = [
    'where',
    'when',
    'vehicle',
    ...(hasFlightStep ? (['flight'] as const) : []),
    'extras',
    'review',
  ];
  const stepIndex = steps.indexOf(step as StepKey);

  const selectedOption =
    quote?.options.find(
      option => option.vehicle.id === selectedId && isSelectable(option),
    ) ?? null;
  /** Meet & Greet the API does not add itself: the office's own fee. */
  const extraFee =
    greetKind === 'request' && wantsMeetGreet(draft, greetKind)
      ? rules.meetGreetFee
      : 0;
  const selectedPrice =
    selectedOption?.price && selectedOption.booking !== 'office_quote'
      ? withMeetGreetFee(selectedOption.price, extraFee)
      : null;
  const priceText = !selectedOption
    ? ''
    : selectedPrice
    ? `${formatMoney(selectedPrice.total)} ${currency}`
    : 'Price on request';

  const setStepError = (key: StepKey, message: string) =>
    setErrors(current => ({ ...current, [key]: message }));

  const update = (patch: Partial<Draft>) => {
    if (patch.paymentMethod !== undefined) {
      paymentChosen.current = true;
    }
    setDraft(current => ({ ...current, ...patch }));
    if (stepIndex >= 0) {
      setStepError(steps[stepIndex], '');
    }
    setBookingError('');
  };

  const goTo = (next: Screen, forward: boolean) => {
    setIsForward(forward);
    setStep(next);
  };
  const goNext = (from: StepKey) => {
    const next = steps[steps.indexOf(from) + 1];
    if (next) {
      setStepError(next, '');
      goTo(next, true);
    }
  };

  const handleBack = () => {
    if (step === 'done') {
      onViewJourneys();
      return;
    }
    if (step === 'pay') {
      if (booking) {
        onOpenTrip(booking.id);
      }
      return;
    }
    if (useBookingStore.getState().isBooking || isChanging) {
      return;
    }
    setBookingError('');
    setCallOffice(null);
    if (stepIndex === 0) {
      onBack();
    } else {
      goTo(stepIndex > 0 ? steps[stepIndex - 1] : 'vehicle', false);
    }
  };
  useBackHandler(true, handleBack);

  useEffect(() => {
    fetchPlaces();
    fetchVehicles();
    return () => clearQuote();
  }, [clearQuote, fetchPlaces, fetchVehicles]);

  // Typed on the home screen: look it up once this page has slid in.
  useEffect(() => {
    if (!initialDestination) {
      return;
    }
    const timer = setTimeout(
      () =>
        setPlaceSearch({
          target: { kind: 'dropoff' },
          query: initialDestination,
        }),
      380,
    );
    return () => clearTimeout(timer);
  }, [initialDestination]);

  // app-config can arrive after the screen opened.
  useEffect(() => {
    setDraft(current =>
      current.hours < rules.hourlyMinimumHours
        ? { ...current, hours: rules.hourlyMinimumHours }
        : current,
    );
  }, [rules.hourlyMinimumHours]);

  // Step 7: the ways this customer may pay now, and the company invoice.
  useEffect(() => {
    if (step === 'review' && isAuthenticated && !changeMode) {
      fetchPreferences();
      fetchCompany();
    }
  }, [step, isAuthenticated, changeMode, fetchPreferences, fetchCompany]);

  // Start with the default way to pay; follow the list when it changes.
  const methodsKey = payment.methods.join(',');
  useEffect(() => {
    setDraft(current => {
      const allowed = methodsKey ? methodsKey.split(',') : [];
      const keep =
        paymentChosen.current &&
        current.paymentMethod !== null &&
        allowed.includes(current.paymentMethod);
      const wanted = keep ? current.paymentMethod : payment.initial;
      return wanted === current.paymentMethod
        ? current
        : { ...current, paymentMethod: wanted };
    });
  }, [methodsKey, payment.initial]);

  // Step 2: each Date field shows the day chosen before its time, else the
  // day of the chosen time (in the business time zone).
  const dayFor = (field: DateField) => {
    const value = draft[field];
    return (
      pendingDays[field] ??
      (value ? dayOfInstant(new Date(value), timezone) : null)
    );
  };
  const days = { pickupAt: dayFor('pickupAt'), returnAt: dayFor('returnAt') };
  const limitsFor = (field: DateField) =>
    limitsOf(minimumFor(field, draft), rules.maxAdvanceDays, timezone);

  // Not mapped in the store: read straight from app-config (null = none).
  const crossBorderRaw = (rawConfig as Record<string, unknown> | null)?.[
    'booking.cross_border_min_notice_hours'
  ];
  const crossBorderHours =
    typeof crossBorderRaw === 'number' ? crossBorderRaw : null;

  /** A time for a field (null: only its day is chosen). */
  const setWhen = (field: DateField, iso: string | null, day: number) => {
    const patch: Partial<Draft> = { [field]: iso };
    const nextDays = { ...pendingDays, [field]: iso ? null : day };
    if (field === 'pickupAt') {
      const next = { ...draft, pickupAt: iso };
      // The return cannot be before the new pickup: choose it again.
      if (
        iso &&
        draft.returnAt &&
        draft.returnAt < minimumFor('returnAt', next)
      ) {
        patch.returnAt = null;
        nextDays.returnAt = dayOfInstant(new Date(draft.returnAt), timezone);
      }
      if (nextDays.returnAt !== null && nextDays.returnAt < day) {
        nextDays.returnAt = null;
      }
    }
    update(patch);
    setPendingDays(nextDays);
  };

  const openPicker = (kind: 'date' | 'time', field: DateField) =>
    // A time needs its day first; the time sheet follows the date.
    setSheet({ kind: kind === 'time' && !days[field] ? 'date' : kind, field });

  const handleDateDone = (field: DateField, day: number) => {
    const value = draft[field];
    if (value) {
      const clock = clockOf(value, timezone);
      if (isTimeAllowed(day, clock, limitsFor(field))) {
        setWhen(field, toIso(day, clock, timezone), day);
        setSheet(null);
        return;
      }
    }
    // No time yet, or it cannot be on that day: choose the time next.
    setWhen(field, null, day);
    setSheet({ kind: 'time', field });
  };

  const handleTimeDone = (field: DateField, clock: Clock) => {
    const day = days[field];
    if (day !== null) {
      setWhen(field, toIso(day, clock, timezone), day);
    }
    setSheet(null);
  };

  /** pickup_in_past: the pickup time sheet again, with the API's message. */
  const openPickupTimeAgain = (message: string) =>
    setSheet({
      kind: days.pickupAt !== null ? 'time' : 'date',
      field: 'pickupAt',
      message,
    });

  const renderSheet = () => {
    if (!sheet) {
      return null;
    }
    const { kind, field, message } = sheet;
    const name = field === 'pickupAt' ? 'Pickup' : 'Return';
    const zone = `${cityOf(timezone)} time`;
    const limits = limitsFor(field);
    const day = days[field];
    if (kind === 'date' || day === null) {
      return (
        <DateSheet
          key={`date-${field}`}
          title={`${name} date`}
          subtitle={zone}
          value={day}
          limits={limits}
          timeZone={timezone}
          onDone={picked => handleDateDone(field, picked)}
          onCancel={() => setSheet(null)}
        />
      );
    }
    const value = draft[field];
    return (
      <TimeSheet
        key={`time-${field}-${day}-${message ?? ''}`}
        title={`${name} time`}
        subtitle={`${shortDate(day)} · ${zone}`}
        message={message}
        day={day}
        initial={value ? clockOf(value, timezone) : DEFAULT_CLOCK}
        limits={limits}
        h24={h24}
        onDone={clock => handleTimeDone(field, clock)}
        onCancel={() => setSheet(null)}
      />
    );
  };

  /** Asks for prices; a failure is shown on the step that holds the value. */
  const runQuote = async (
    body: QuoteRequest,
    origin: StepKey,
  ): Promise<boolean> => {
    const result: QuoteResult = await requestQuote(body);
    if (result.ok) {
      setFailedKey(null);
      // Meet & Greet is for airport pickups only.
      if (!result.quote.airport?.pickup) {
        setDraft(current =>
          current.meetGreet ? { ...current, meetGreet: false } : current,
        );
      }
      return true;
    }
    if (result.code === 'replaced') {
      return false;
    }
    setFailedKey(quoteKeyOf(body));
    const target = quoteErrorStep(result.code, result.fields) ?? origin;
    const targetIndex = steps.indexOf(target);
    const originIndex = steps.indexOf(origin);
    if (targetIndex >= 0 && targetIndex < originIndex) {
      setStepError(target, result.message);
      goTo(target, false);
    } else {
      setStepError(origin, result.message);
    }
    if (result.code === 'pickup_in_past') {
      openPickupTimeAgain(result.message);
    }
    return false;
  };

  const runQuoteRef = useRef(runQuote);
  useEffect(() => {
    runQuoteRef.current = runQuote;
  });

  // Steps 4 to 7: a change to the extras asks for a new price (new quoteId).
  useEffect(() => {
    if (
      !PRICED_STEPS.includes(step) ||
      !request ||
      !requestKey ||
      requestKey === quoteKey ||
      requestKey === failedKey ||
      isQuoting ||
      isApplyingPromo
    ) {
      return;
    }
    const timer = setTimeout(
      () => runQuoteRef.current(request, step as StepKey),
      REPRICE_DELAY_MS,
    );
    return () => clearTimeout(timer);
    // `request` is rebuilt on every render; requestKey says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, requestKey, quoteKey, failedKey, isQuoting, isApplyingPromo]);

  const retryPrice = () => {
    if (request && stepIndex >= 0) {
      setStepError(steps[stepIndex], '');
      runQuote(request, steps[stepIndex]);
    }
  };

  const handleWhereNext = () => {
    const problem = whereProblem(draft);
    if (problem) {
      setStepError('where', problem);
      return;
    }
    goNext('where');
  };

  const handleWhenNext = async () => {
    const where = whereProblem(draft);
    if (where) {
      setStepError('where', where);
      goTo('where', false);
      return;
    }
    const when = whenProblem(draft);
    if (when) {
      setStepError('when', when);
      return;
    }
    if (!request) {
      return;
    }
    setStepError('when', '');
    // Nothing changed since the last price: no need to ask again.
    if (isFresh && quote && !isExpired(quote)) {
      goNext('when');
      return;
    }
    if (await runQuote(request, 'when')) {
      setStepError('vehicle', '');
      goTo('vehicle', true);
    }
  };

  // "Apply": the same trip again with the code. The server decides.
  const handleApplyPromo = async (code: string) => {
    const body = buildQuoteRequest(draft, code);
    if (!body) {
      return;
    }
    setIsApplyingPromo(true);
    setPromoError('');
    const result = await requestQuote(body);
    setIsApplyingPromo(false);
    if (!result.ok) {
      if (result.code !== 'replaced') {
        setPromoError(result.message);
      }
      return;
    }
    if (result.quote.promo?.applied) {
      setPromoCode(code);
    } else {
      // Prices in this answer are without discount: stop sending the code.
      setPromoCode(null);
      setPromoError(
        result.quote.promo?.error?.message ?? 'This code cannot be used.',
      );
    }
  };

  const handleRemovePromo = () => {
    setPromoCode(null);
    setPromoError('');
  };

  const handleSkipFlight = () => {
    update({
      flight: '',
      airline: '',
      returnFlight: '',
      returnAirline: '',
      departureFlight: '',
      departureAirline: '',
    });
    goNext('flight');
  };

  const handleConfirm = async () => {
    const method = draft.paymentMethod;
    if (!quote || !selectedOption || !method || !request) {
      return;
    }
    setBookingError('');
    if (flightProblem(draft, needs) ?? signProblem(draft, greetKind)) {
      goTo('flight', false);
      return;
    }
    const textOrNull = (value: string) => value.trim() || null;
    const toFlight = (airline: string, number: string) =>
      number.trim()
        ? {
            airline: textOrNull(airline),
            number: fullFlightNumber(airline, number),
          }
        : null;
    const body: CreateBookingRequest = {
      quoteId: quote.quoteId,
      vehicleId: selectedOption.vehicle.id,
      paymentMethod: method,
      childSeats: SEATS.map(seat => ({
        type: seat.type,
        count: draft.seats[seat.type],
      })).filter(seat => seat.count > 0),
      flight: airportPickup ? toFlight(draft.airline, draft.flight) : null,
      returnFlight: returnPickup
        ? toFlight(draft.returnAirline, draft.returnFlight)
        : null,
      nameSign:
        airportPickup && draft.meetGreet ? textOrNull(draft.nameSign) : null,
      notes: notesWithFlights(draft, needs, quote.airport, extraFee),
      ...(method === 'invoice' && draft.companyRef.trim()
        ? { companyRef: draft.companyRef.trim() }
        : {}),
      acceptTerms: true,
      ...(contactNeeded(draft, isAuthenticated)
        ? {
            contact: {
              name: draft.contact.name.trim(),
              phone: draft.contact.phone.trim(),
              email: draft.contact.email.trim(),
            },
          }
        : {}),
    };
    const result = await createBooking(body);

    if (result.ok) {
      const booked = result.booking;
      setBooking(booked);
      rememberAirline(
        [
          { airline: draft.airline, number: draft.flight },
          { airline: draft.departureAirline, number: draft.departureFlight },
          { airline: draft.returnAirline, number: draft.returnFlight },
        ].find(item => item.number.trim())?.airline ?? '',
      );
      // The API says if a card is needed now; pay in car and company
      // invoice never open the card sheet.
      const paysInApp =
        booked.paymentMethod !== 'in_car' && booked.paymentMethod !== 'invoice';
      goTo(booked.payment?.action && paysInApp ? 'pay' : 'done', true);
      return;
    }
    setBookingError(result.message);
    switch (result.errorCode) {
      case 'promo_not_valid':
        // Already used, first trip only, used up, expired: the server says why.
        Alert.alert('Promo code', result.message);
        setPromoCode(null);
        setPromoError('');
        setBookingError(
          'We removed the code and refreshed your price. Please check it and slide again.',
        );
        break;
      case 'quote_expired':
      case 'quote_not_found':
      case 'quote_used':
      case 'child_seats_mismatch':
        setBookingError(
          'We refreshed your price. Please check it and slide again.',
        );
        runQuote(request, 'review');
        break;
      case 'vehicle_not_available':
        setBookingError('');
        setStepError(
          'vehicle',
          'This vehicle is not available any more. Please choose another.',
        );
        goTo('vehicle', false);
        runQuote(request, 'vehicle');
        break;
      case 'pickup_in_past':
        setBookingError('');
        setStepError('when', result.message);
        goTo('when', false);
        openPickupTimeAgain(result.message);
        break;
      case 'payment_method_off':
        setBookingError(
          'This way to pay is not available right now. Please choose again and slide to book.',
        );
        paymentChosen.current = false;
        fetchAppConfig();
        if (isAuthenticated) {
          fetchPreferences();
        }
        break;
      case 'invoice_not_allowed':
        setBookingError(
          'Company invoice is not available for you right now. Please choose another way to pay.',
        );
        paymentChosen.current = false;
        fetchCompany();
        fetchPreferences();
        break;
      case 'guest_booking_off':
        // The office switched it off meanwhile: show the sign-in card too.
        setBookingError('');
        fetchAppConfig();
        onOpenLogin();
        break;
      case 'unauthorized':
      case 'session_ended':
      case 'token_expired':
        setBookingError('Please sign in again to book.');
        onOpenLogin();
        break;
      case 'account_not_ready':
        // Reloading the account opens the missing sign-up step.
        loadAccount();
        break;
      case 'rate_limited':
        setBookingError('Too many tries, please wait.');
        break;
    }
  };

  /** POST …/change with the new quote (guide 11e). */
  const handleConfirmChange = async () => {
    if (!changeOf || !quote || !selectedOption || !request) {
      return;
    }
    setBookingError('');
    setCallOffice(null);
    setIsChanging(true);
    const result = await changeTrip(changeOf.id, {
      quoteId: quote.quoteId,
      vehicleId: selectedOption.vehicle.id,
      childSeats: SEATS.map(seat => ({
        type: seat.type,
        count: draft.seats[seat.type],
      })).filter(seat => seat.count > 0),
    });
    setIsChanging(false);
    if (result.ok) {
      onChanged?.(result.booking);
      return;
    }
    const phone = config.supportPhone || null;
    switch (result.code) {
      case 'too_late_to_change':
      case 'trip_started':
        setBookingError(
          result.code === 'too_late_to_change'
            ? 'It is too late to change this trip in the app. Please call the office.'
            : 'Your trip has already started. Please call the office.',
        );
        setCallOffice(phone);
        break;
      case 'type_cannot_change':
        setBookingError(
          'One way, round trip and hourly cannot be switched. Cancel this trip and book a new one.',
        );
        break;
      case 'change_pending':
      case 'booking_status_changed': {
        // Already asked, or the office was faster: show the trip as it is now.
        Alert.alert(
          result.code === 'change_pending'
            ? 'Change already asked'
            : 'Your trip was updated',
          result.code === 'change_pending'
            ? 'You already asked for a change. The office will confirm it.'
            : 'The office updated your trip meanwhile. Here it is again.',
        );
        try {
          onChanged?.(await fetchTrip(changeOf.id));
        } catch {
          onBack();
        }
        break;
      }
      case 'promo_not_valid':
        Alert.alert('Promo code', result.message);
        setPromoCode(null);
        setPromoError('');
        setBookingError(
          'We removed the code and refreshed your price. Please check it and confirm again.',
        );
        break;
      case 'quote_expired':
      case 'quote_not_found':
      case 'quote_used':
      case 'child_seats_mismatch':
        setBookingError(
          'We refreshed your price. Please check it and confirm again.',
        );
        runQuote(request, 'review');
        break;
      case 'vehicle_not_available':
        setStepError(
          'vehicle',
          'This vehicle is not available any more. Please choose another.',
        );
        goTo('vehicle', false);
        runQuote(request, 'vehicle');
        break;
      case 'pickup_in_past':
        setStepError('when', result.message);
        goTo('when', false);
        openPickupTimeAgain(result.message);
        break;
      case 'rate_limited':
        setBookingError('Too many tries, please wait.');
        break;
      default:
        setBookingError(result.message);
    }
  };

  const handlePlaceSelected = (target: PlaceTarget, picked: PickedPlace) => {
    switch (target.kind) {
      case 'pickup':
        update({ pickup: picked });
        break;
      case 'dropoff':
        update({ dropoff: picked });
        break;
      case 'stop':
        update({
          stops: draft.stops.map((stop, index) =>
            index === target.index ? picked : stop,
          ),
        });
        break;
      case 'newStop':
        update({ stops: [...draft.stops, picked] });
        break;
      case 'airport': {
        const airport = { ...picked, isAirport: true };
        const code =
          airports.find(item => item.name === picked.address)?.code ??
          SEARCHED_AIRPORT;
        update(
          draft.tripType === 'hourly' || draft.airportDirection === 'from'
            ? { airportCode: code, pickup: airport }
            : { airportCode: code, dropoff: airport },
        );
        break;
      }
    }
    setPlaceSearch(null);
  };

  if (step === 'pay' && booking) {
    return (
      <View
        style={[
          styles.root,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <StatusBar barStyle="dark-content" />
        <BookingPayStep booking={booking} onOpenTrip={onOpenTrip} />
      </View>
    );
  }

  if (step === 'done' && booking) {
    return <BookingSuccess booking={booking} onDone={onViewJourneys} />;
  }

  const summary = (
    <TripSummary
      draft={draft}
      timezone={timezone}
      distanceKm={quote ? quote.distanceKm : null}
    />
  );
  const canContinue = isFresh && !isQuoting && selectedOption !== null;
  const vehicleGone =
    isFresh && !isQuoting && !selectedOption
      ? 'The vehicle you chose is not available for these answers. Go back and choose another.'
      : '';
  const errorOf = (key: StepKey) => errors[key] ?? '';
  const pricedError = (key: StepKey) => {
    const message = errorOf(key) || vehicleGone;
    return { error: message, onRetry: errorOf(key) ? retryPrice : undefined };
  };

  const renderStep = () => {
    switch (step) {
      case 'where':
        return (
          <StepWhere
            draft={draft}
            update={update}
            tripTypes={tripTypes}
            startAtAirport={startAtAirport}
            airports={airports}
            isLoadingAirports={isLoadingAirports}
            airportsError={airportsError}
            onRetryAirports={fetchAirports}
            savedAddresses={isAuthenticated ? savedAddresses : []}
            error={errorOf('where')}
            onPickPlace={target => setPlaceSearch({ target, query: '' })}
            onNext={handleWhereNext}
          />
        );
      case 'when':
        return (
          <StepWhen
            draft={draft}
            update={update}
            timezone={timezone}
            hourlyMinimumHours={rules.hourlyMinimumHours}
            days={days}
            h24={h24}
            notes={whenNotes(draft, rules.minNoticeMinutes, crossBorderHours)}
            error={errorOf('when')}
            isQuoting={isQuoting}
            onOpen={openPicker}
            onNext={handleWhenNext}
          />
        );
      case 'vehicle':
        return (
          <StepVehicle
            top={summary}
            quote={quote}
            isFresh={isFresh}
            isQuoting={isQuoting}
            error={errorOf('vehicle')}
            onRetry={retryPrice}
            currency={currency}
            selectedOption={selectedOption}
            onSelect={id => {
              setSelectedId(id);
              setStepError('vehicle', '');
            }}
            onViewPhotos={setDetailVehicle}
            onEditTrip={() => goTo('where', false)}
            onNext={() => goNext('vehicle')}
          />
        );
      case 'flight':
        return (
          <StepFlight
            top={summary}
            draft={draft}
            update={update}
            needs={needs}
            meetGreetKind={greetKind}
            meetGreetFee={rules.meetGreetFee}
            {...pricedError('flight')}
            priceText={priceText}
            isPricing={isQuoting || !isFresh}
            canContinue={canContinue}
            onSkip={handleSkipFlight}
            onNext={() => goNext('flight')}
            changeMode={changeMode}
          />
        );
      case 'extras':
        return (
          <StepExtras
            top={summary}
            draft={draft}
            update={update}
            rules={rules}
            currency={currency}
            quote={quote}
            price={selectedPrice}
            isPricing={isQuoting || !isFresh}
            canContinue={canContinue}
            {...pricedError('extras')}
            promoCode={promoCode}
            promoError={promoError}
            isApplyingPromo={isApplyingPromo}
            onApplyPromo={handleApplyPromo}
            onRemovePromo={handleRemovePromo}
            priceText={priceText}
            onNext={() => goNext('extras')}
            changeMode={changeMode}
          />
        );
      case 'review':
        if (changeOf) {
          return (
            <ChangeReview
              draft={draft}
              option={selectedOption}
              oldPrice={changeOf.price}
              promoCode={promoCode}
              timezone={timezone}
              currency={currency}
              isPricing={isQuoting}
              isFresh={isFresh}
              priceError={errorOf('review')}
              onRetryPrice={retryPrice}
              changeError={bookingError || vehicleGone}
              callOffice={callOffice}
              isChanging={isChanging}
              onEdit={target => goTo(target, false)}
              onConfirm={handleConfirmChange}
            />
          );
        }
        return (
          <BookingReview
            draft={draft}
            update={update}
            quote={quote}
            option={selectedOption}
            hasFlightStep={hasFlightStep}
            needs={needs}
            extraFee={extraFee}
            meetGreetKind={greetKind}
            promoCode={promoCode}
            payment={payment}
            isPricing={isQuoting}
            isFresh={isFresh}
            priceError={errorOf('review')}
            onRetryPrice={retryPrice}
            bookingError={bookingError || vehicleGone}
            onEdit={target => goTo(target, false)}
            onConfirm={handleConfirm}
            onOpenLogin={onOpenLogin}
          />
        );
      default:
        return null;
    }
  };

  return (
    <View style={styles.root}>
      <Recede
        active={placeSearch !== null || detailVehicle !== null}
        style={styles.body}
      >
        <StatusBar barStyle="light-content" />
        <PageHeader
          title={
            changeMode && step === 'review'
              ? 'Review your change'
              : STEP_TITLES[step as StepKey] ?? ''
          }
          eyebrow={
            stepIndex >= 0
              ? `${changeOf ? `Change ${changeOf.number} · ` : ''}Step ${
                  stepIndex + 1
                } of ${steps.length}`
              : config.businessName
          }
          onBack={handleBack}
        />
        <View style={styles.progress}>
          {steps.map((item, index) => (
            <ProgressBar key={item} done={index <= stepIndex} />
          ))}
        </View>

        <EnterView key={step} style={styles.flex} fromX={isForward ? 90 : -90}>
          {renderStep()}
        </EnterView>
      </Recede>

      <PageTransition
        visible={placeSearch !== null}
        from="bottom"
        onBack={() => setPlaceSearch(null)}
      >
        {placeSearch ? (
          <PlaceSearchScreen
            title={placeTitle(placeSearch.target)}
            initialQuery={placeSearch.query}
            onBack={() => setPlaceSearch(null)}
            airportsOnly={placeSearch.target.kind === 'airport'}
            onOpenLogin={onOpenLogin}
            onSelect={picked => handlePlaceSelected(placeSearch.target, picked)}
          />
        ) : null}
      </PageTransition>

      <PageTransition
        visible={detailVehicle !== null}
        onBack={() => setDetailVehicle(null)}
      >
        {detailVehicle ? (
          <VehicleDetailScreen
            vehicle={detailVehicle}
            actionLabel="Choose this vehicle"
            onAction={() => {
              setSelectedId(detailVehicle.id);
              setDetailVehicle(null);
            }}
            onBack={() => setDetailVehicle(null)}
          />
        ) : null}
      </PageTransition>

      <BottomSheet visible={sheet !== null} onBack={() => setSheet(null)}>
        {renderSheet()}
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ECE7DD' },
  body: { backgroundColor: COLORS.page, overflow: 'hidden' },
  flex: { flex: 1 },
  progress: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 2,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#DFE2EA',
    overflow: 'hidden',
  },
  progressBarDone: {
    flex: 1,
    backgroundColor: COLORS.brand,
    transformOrigin: 'left',
  },
});

export default BookingScreen;
