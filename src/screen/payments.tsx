import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import {
  Constants,
  handleURLCallback,
  initPaymentSheet,
  initStripe,
  PaymentSheetError,
  presentPaymentSheet,
} from '@stripe/stripe-react-native';
import { formatDateTime, formatMoney } from '../api';
import {
  Booking,
  BookingPayment,
  PaymentSheetData,
  PaymentStatus,
  TimelineEvent,
  useAppConfigStore,
  useTripsStore,
} from '../store';
import { Button, ButtonRow, COLORS, ErrorCard, MAX_CONTENT_WIDTH } from './ui';

/** Brings the customer back to the app after a bank (3-D Secure) check. */
const URL_SCHEME = 'valiantlimo';
export const STRIPE_RETURN_URL = `${URL_SCHEME}://stripe-redirect`;

export type SheetResult =
  | { status: 'completed' }
  | { status: 'canceled' }
  | { status: 'failed'; message: string };

/** Sent to the API so the ephemeral key fits this SDK. */
export const getStripeApiVersion = (): string | undefined => {
  try {
    return Constants?.API_VERSIONS?.CORE || undefined;
  } catch {
    return undefined;
  }
};

let isListeningForLinks = false;
const listenForStripeLinks = () => {
  if (isListeningForLinks) {
    return;
  }
  isListeningForLinks = true;
  Linking.addEventListener('url', ({ url }) => {
    if (url.startsWith(`${URL_SCHEME}://`)) {
      handleURLCallback(url).catch(() => {});
    }
  });
};

/**
 * How a booking is paid, for trip screens and lists: "Cash", "Card",
 * "Pay in car" or "Company invoice · {company}".
 */
export const paymentMethodText = (
  booking: Pick<Booking, 'paymentMethod' | 'company'>,
  method: string = booking.paymentMethod,
): string => {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'card':
      return 'Card';
    case 'in_car':
      return 'Pay in car';
    case 'invoice':
      return booking.company?.name
        ? `Company invoice · ${booking.company.name}`
        : 'Company invoice';
    default:
      return method ? String(method) : '';
  }
};

/** The company's reference on an invoice trip (PO, cost centre …), or null. */
export const companyReferenceText = (
  booking: Pick<Booking, 'paymentMethod' | 'company'>,
) =>
  booking.paymentMethod === 'invoice' && booking.company?.reference
    ? `Reference: ${booking.company.reference}`
    : null;

export const moneyText = (cents: number, currency: string) =>
  `${formatMoney(cents)} ${currency}`;

/** The sheet's own button: what the customer agrees to. */
export const sheetButtonLabel = (sheet: PaymentSheetData) =>
  sheet.mode === 'setup'
    ? 'Save card'
    : `${sheet.hold ? 'Reserve' : 'Pay'} ${moneyText(
        sheet.amount,
        sheet.currency,
      )}`;

export const sheetNote = (sheet: PaymentSheetData): string | null => {
  if (sheet.mode === 'setup') {
    return 'Nothing is charged now.';
  }
  return sheet.hold
    ? 'The money is only reserved. It is taken when we confirm your booking.'
    : null;
};

const SHEET_APPEARANCE = {
  colors: {
    primary: COLORS.brand,
    background: '#FFFFFF',
    componentBackground: '#FFFFFF',
    componentBorder: '#DCD4C6',
    componentDivider: COLORS.line,
    primaryText: COLORS.ink,
    secondaryText: COLORS.muted,
    componentText: COLORS.ink,
    placeholderText: COLORS.placeholder,
    icon: COLORS.muted,
    error: COLORS.error,
  },
  shapes: { borderRadius: 14, borderWidth: 1 },
  primaryButton: {
    colors: { background: COLORS.gold, text: '#1B1309', border: COLORS.gold },
    shapes: { borderRadius: 12 },
  },
};

/**
 * Shows Stripe's payment sheet for one POST …/payment answer.
 * The key comes from the API every time, because the office can change it.
 */
export const openPaymentSheet = async (
  sheet: PaymentSheetData,
): Promise<SheetResult> => {
  try {
    listenForStripeLinks();
    await initStripe({
      publishableKey: sheet.publishableKey,
      urlScheme: URL_SCHEME,
    });
    const common = {
      merchantDisplayName: sheet.merchantName,
      customerId: sheet.customerId,
      customerEphemeralKeySecret: sheet.ephemeralKey,
      allowsDelayedPaymentMethods: false,
      returnURL: STRIPE_RETURN_URL,
      style: 'alwaysLight' as const,
      appearance: SHEET_APPEARANCE,
      primaryButtonLabel: sheetButtonLabel(sheet),
    };
    const { error: initError } = await initPaymentSheet(
      sheet.mode === 'setup'
        ? { ...common, setupIntentClientSecret: sheet.clientSecret }
        : { ...common, paymentIntentClientSecret: sheet.clientSecret },
    );
    if (initError) {
      return { status: 'failed', message: initError.message };
    }
    const { error } = await presentPaymentSheet();
    if (!error) {
      return { status: 'completed' };
    }
    if (error.code === PaymentSheetError.Canceled) {
      return { status: 'canceled' };
    }
    return { status: 'failed', message: error.message };
  } catch (err: unknown) {
    return {
      status: 'failed',
      message: err instanceof Error ? err.message : 'The payment did not open.',
    };
  }
};

export type PayOutcome =
  | { kind: 'done'; result: SheetResult; booking: Booking | null }
  | { kind: 'not_started'; code: string | null; message: string };

/**
 * POST …/payment → sheet → always POST …/payment/check, whatever the
 * sheet result was.
 */
export const useCardPayment = () => {
  const startPayment = useTripsStore(state => state.startPayment);
  const checkPayment = useTripsStore(state => state.checkPayment);
  const [sheet, setSheet] = useState<PaymentSheetData | null>(null);
  const [isPaying, setIsPaying] = useState(false);

  const check = useCallback(
    async (bookingId: string): Promise<Booking | null> => {
      // Safe to call more than once, so one retry covers a network blip.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await checkPayment(bookingId);
        } catch {
          // try again below
        }
      }
      return null;
    },
    [checkPayment],
  );

  const pay = useCallback(
    async (bookingId: string): Promise<PayOutcome> => {
      setIsPaying(true);
      try {
        const start = await startPayment(bookingId, getStripeApiVersion());
        if (!start.ok) {
          return {
            kind: 'not_started',
            code: start.code,
            message: start.message,
          };
        }
        setSheet(start.sheet);
        const result = await openPaymentSheet(start.sheet);
        return { kind: 'done', result, booking: await check(bookingId) };
      } finally {
        setIsPaying(false);
      }
    },
    [check, startPayment],
  );

  return { pay, sheet, isPaying };
};

const NOT_AVAILABLE =
  'Card payment is not available right now. You can pay in cash instead: please call the office to change it.';

/** Text for errors from POST …/payment. null: just reload, no message. */
export const startErrorText = (code: string | null, message: string) => {
  switch (code) {
    case 'card_payments_off':
      return NOT_AVAILABLE;
    case 'nothing_to_pay':
    case 'booking_status_changed':
      return null;
    default:
      return message;
  }
};

export const TestModeTag = () => (
  <View style={styles.testTag} accessibilityLabel="Test mode, no real money">
    <Text style={styles.testTagText}>TEST MODE</Text>
  </View>
);

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  none: '',
  card_needed: 'Card needed',
  card_saved: 'Card saved',
  authorized: 'Money reserved',
  paid: 'Paid',
  partly_refunded: 'Partly refunded',
  refunded: 'Refunded',
  failed: 'Payment failed',
};

const TIMELINE_LABELS: Record<string, string> = {
  created: 'Booked',
  confirmed: 'Confirmed',
  priced: 'Price sent',
  price_accepted: 'Price accepted',
  awaiting_payment: 'Waiting for payment',
  card_saved: 'Card saved',
  payment_held: 'Money reserved',
  payment_received: 'Payment received',
  payment_failed: 'Payment failed',
  refunded: 'Refund sent',
  refund_scheduled: 'Refund planned',
  refund_waiting: 'Refund waiting for the office',
  refund_kept: 'Refund kept for the fee',
  declined: 'Declined',
  cancelled: 'Cancelled',
  return_cancelled: 'Return trip cancelled',
  paid_in_car: 'Paid in the car',
  change_requested: 'Change requested',
  change_applied: 'Change made',
  change_declined: 'Change declined',
  change_withdrawn: 'Change taken back',
  details_updated: 'Details updated',
  time_changed: 'Time changed',
};

/** Friendly text for a timeline event; null for types the app does not know. */
export const timelineText = (
  event: TimelineEvent,
  currency: string,
  timezone?: string,
) => {
  const label = TIMELINE_LABELS[event.type];
  if (!label) {
    return null;
  }
  const parts = [label];
  if (typeof event.data?.amount === 'number') {
    parts.push(moneyText(event.data.amount, currency));
  }
  // refund_scheduled: when the refund starts by itself.
  if (event.data?.at && timezone) {
    parts.push(`starts ${formatDateTime(event.data.at, timezone)}`);
  }
  if (event.data?.card) {
    parts.push(event.data.card);
  }
  return parts.join(' · ');
};

/** Time left to pay: "42:10 left", "3 h 5 min left". */
export const leftText = (ms: number) => {
  const totalMinutes = Math.ceil(ms / 60000);
  if (totalMinutes > 60 * 24) {
    return `${Math.floor(totalMinutes / (60 * 24))} d ${Math.floor(
      (totalMinutes % (60 * 24)) / 60,
    )} h left`;
  }
  if (totalMinutes > 60) {
    return `${Math.floor(totalMinutes / 60)} h ${totalMinutes % 60} min left`;
  }
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(
    2,
    '0',
  )} left`;
};

/** "Pay by … or the booking is cancelled", counting down every second. */
const PayByCountdown = ({
  payBy,
  timezone,
  onExpired,
}: {
  payBy: string;
  timezone: string;
  onExpired: () => void;
}) => {
  const deadline = new Date(payBy).getTime();
  const [now, setNow] = useState(Date.now());
  const expiredFor = useRef<number | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (now >= deadline && expiredFor.current !== deadline) {
      expiredFor.current = deadline;
      onExpired();
    }
  }, [deadline, now, onExpired]);

  return (
    <View style={styles.payBy}>
      <Text style={styles.payByText}>
        Pay by {formatDateTime(payBy, timezone)} or the booking is cancelled
      </Text>
      <Text style={styles.payByLeft}>
        {now < deadline ? leftText(deadline - now) : 'Time is up'}
      </Text>
    </View>
  );
};

/** The "Payment" card on the trip screen. Its button follows payment.action only. */
export const PaymentCard = ({
  booking,
  onBookingChange,
  onReload,
}: {
  booking: Booking;
  onBookingChange: (booking: Booking) => void;
  onReload: () => Promise<void> | void;
}) => {
  const { timezone, currency, supportPhone } = useAppConfigStore(
    state => state.config,
  );
  const { pay, sheet, isPaying } = useCardPayment();
  const inCarText = useAppConfigStore(state => state.config.booking.inCarText);
  const [message, setMessage] = useState('');
  const payment: BookingPayment | null | undefined = booking.payment;

  if (!payment) {
    return null;
  }

  const handlePay = async () => {
    setMessage('');
    const outcome = await pay(booking.id);
    if (outcome.kind === 'not_started') {
      const text = startErrorText(outcome.code, outcome.message);
      await onReload();
      if (text) {
        setMessage(text);
      }
      return;
    }
    if (outcome.booking) {
      onBookingChange(outcome.booking);
    } else {
      await onReload();
    }
    // A declined card shows its reason in payment.error; other sheet
    // problems (it did not open at all) are shown here.
    if (
      outcome.result.status === 'failed' &&
      outcome.booking?.payment?.status !== 'failed'
    ) {
      setMessage(outcome.result.message);
    }
  };

  const statusText = PAYMENT_STATUS_LABELS[payment.status];
  const buttonLabel =
    payment.action === 'pay'
      ? `Pay ${moneyText(payment.amountDue, currency)}`
      : payment.action === 'add_card'
      ? 'Add card'
      : null;
  const note = sheet ? sheetNote(sheet) : null;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.label}>PAYMENT</Text>
        {sheet?.testMode ? <TestModeTag /> : null}
      </View>
      <View style={styles.row}>
        <Text style={styles.method}>
          {paymentMethodText(booking, payment.method)}
          {payment.card ? ` · ${payment.card}` : ''}
        </Text>
        {statusText ? (
          <View
            style={[
              styles.status,
              payment.status === 'failed' && styles.statusFailed,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                payment.status === 'failed' && styles.statusTextFailed,
              ]}
            >
              {statusText}
            </Text>
          </View>
        ) : null}
      </View>
      {companyReferenceText(booking) ? (
        <Text style={styles.meta}>{companyReferenceText(booking)}</Text>
      ) : null}
      {payment.method === 'invoice' ? (
        // The green "Nothing to pay the chauffeur" card says it (and knows
        // about extras paid in cash).
        booking.payChauffeur ? null : (
          <Text style={styles.meta}>
            Billed to your company. Nothing to pay in the app or in the car.
          </Text>
        )
      ) : payment.method === 'in_car' && inCarText ? (
        <Text style={styles.meta}>{inCarText}</Text>
      ) : null}
      {payment.paid > 0 ? (
        <Text style={styles.meta}>
          Paid {moneyText(payment.paid, currency)}
        </Text>
      ) : null}
      {payment.refunded > 0 ? (
        <Text style={styles.meta}>
          Refunded {moneyText(payment.refunded, currency)}
        </Text>
      ) : null}

      {booking.status === 'awaiting_payment' && payment.payBy ? (
        <PayByCountdown
          payBy={payment.payBy}
          timezone={timezone}
          onExpired={onReload}
        />
      ) : null}

      {payment.status === 'failed' && payment.error ? (
        <View style={styles.gap}>
          <ErrorCard message={payment.error} />
        </View>
      ) : null}
      {message ? (
        <View style={styles.gap}>
          <ErrorCard
            message={message}
            actionLabel="Call office"
            onAction={
              supportPhone && message === NOT_AVAILABLE
                ? () =>
                    Linking.openURL(
                      `tel:${supportPhone.replace(/[^+\d]/g, '')}`,
                    ).catch(() => {})
                : undefined
            }
          />
        </View>
      ) : null}

      {buttonLabel ? (
        <View style={styles.gap}>
          <Button
            label={buttonLabel}
            fullWidth
            loading={isPaying}
            onPress={handlePay}
          />
          {note ? <Text style={styles.note}>{note}</Text> : null}
        </View>
      ) : null}
    </View>
  );
};

/**
 * Shown right after a card booking: opens the sheet, then hands the trip
 * from POST …/payment/check to the trip screen.
 */
export const BookingPayStep = ({
  booking,
  onOpenTrip,
}: {
  booking: Booking;
  onOpenTrip: (bookingId: string) => void;
}) => {
  const { currency, supportPhone } = useAppConfigStore(state => state.config);
  const { pay, sheet, isPaying } = useCardPayment();
  const [message, setMessage] = useState('');
  const started = useRef(false);

  const run = useCallback(async () => {
    setMessage('');
    const outcome = await pay(booking.id);
    if (outcome.kind === 'not_started') {
      const text = startErrorText(outcome.code, outcome.message);
      if (text) {
        setMessage(text);
        return;
      }
    }
    onOpenTrip(booking.id);
  }, [booking.id, onOpenTrip, pay]);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      run();
    }
  }, [run]);

  const amount = sheet?.amount ?? booking.payment?.amountDue ?? 0;
  const note = sheet ? sheetNote(sheet) : null;

  return (
    <View style={styles.step}>
      <View style={styles.stepCard}>
        <View style={styles.titleRow}>
          <Text style={styles.label}>{booking.number}</Text>
          {sheet?.testMode ? <TestModeTag /> : null}
        </View>
        <Text style={styles.stepTitle}>
          {sheet?.mode === 'setup' ? 'Save your card' : 'Pay for your trip'}
        </Text>
        {sheet?.mode !== 'setup' && amount > 0 ? (
          <Text style={styles.stepAmount}>{moneyText(amount, currency)}</Text>
        ) : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {isPaying ? (
          <Text style={styles.meta}>Opening the secure payment…</Text>
        ) : null}
      </View>

      {message ? (
        <ErrorCard
          message={message}
          actionLabel="Call office"
          onAction={
            supportPhone && message === NOT_AVAILABLE
              ? () =>
                  Linking.openURL(
                    `tel:${supportPhone.replace(/[^+\d]/g, '')}`,
                  ).catch(() => {})
              : undefined
          }
        />
      ) : null}
      {message ? (
        <ButtonRow>
          <Button
            variant="secondary"
            fullWidth
            label="View my trip"
            onPress={() => onOpenTrip(booking.id)}
          />
          <Button label="Try again" fullWidth onPress={run} />
        </ButtonRow>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  method: {
    flexShrink: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  status: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.brandTint,
  },
  statusFailed: { backgroundColor: COLORS.errorTint },
  statusText: { fontSize: 11.5, fontWeight: '700', color: COLORS.brandDark },
  statusTextFailed: { color: COLORS.error },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 6 },
  gap: { marginTop: 12, gap: 8 },
  note: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
  },
  payBy: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFF6E5',
    borderWidth: 1,
    borderColor: '#F3D9A4',
  },
  payByText: { fontSize: 13.5, lineHeight: 19, color: '#7A4A00' },
  payByLeft: {
    fontSize: 16,
    fontWeight: '700',
    color: '#7A4A00',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  testTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#FFF1D6',
    borderWidth: 1,
    borderColor: '#F0C36A',
  },
  testTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#8A5A00',
  },
  step: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
    gap: 12,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  stepCard: {
    padding: 22,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.card,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 4,
  },
  stepAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 10,
  },
});
