import { useAuthStore, useCardsStore, useTripsStore } from '../src/store';
import { setAuthToken } from '../src/api';
import type { PaymentSheetData } from '../src/store';
import {
  sheetButtonLabel,
  sheetNote,
  startErrorText,
  timelineText,
} from '../src/screen/payments';

type Reply = { status: number; body: unknown };
type Call = { url: string; init: RequestInit };

let calls: Call[] = [];

/** Answers requests in order. */
const mockReplies = (...replies: Reply[]) => {
  calls = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const reply = replies[calls.length];
    calls.push({ url, init });
    return {
      ok: reply.status < 400,
      status: reply.status,
      headers: { get: () => 'application/json' },
      json: async () => reply.body,
    };
  }) as unknown as typeof fetch;
};

const headersOf = (index: number) =>
  calls[index].init.headers as Record<string, string>;
const error = (code: string) => ({
  error: { code, message: `message for ${code}` },
});

const SHEET: PaymentSheetData = {
  mode: 'payment',
  hold: false,
  clientSecret: 'pi_secret',
  paymentId: 'p1',
  customerId: 'cus_1',
  ephemeralKey: 'ek_1',
  publishableKey: 'pk_test_1',
  testMode: true,
  amount: 12345,
  currency: 'CAD',
  merchantName: 'Valiant Limo Toronto',
};

const signIn = () => {
  useAuthStore.setState({ isAuthenticated: true, refreshToken: 'refresh-1' });
  setAuthToken('access-1');
};

beforeEach(() => {
  useAuthStore.getState().clearSession();
  useTripsStore.setState({ guestTrips: [] });
});

test('customers open the sheet on the customer API with the SDK version', async () => {
  signIn();
  mockReplies({ status: 200, body: { data: SHEET } });
  const result = await useTripsStore.getState().startPayment('b1', '2025-01');

  expect(result).toEqual({ ok: true, sheet: SHEET });
  expect(calls[0].url).toMatch(/\/v1\/customer\/bookings\/b1\/payment$/);
  expect(calls[0].init.method).toBe('POST');
  expect(JSON.parse(String(calls[0].init.body))).toEqual({
    stripeApiVersion: '2025-01',
  });
  expect(headersOf(0).Authorization).toBe('Bearer access-1');
});

test('guests pay on the public API with their booking token', async () => {
  useTripsStore.setState({ guestTrips: [{ id: 'g1', token: 'guest-tok' }] });
  mockReplies(
    { status: 200, body: { data: SHEET } },
    { status: 200, body: { data: { id: 'g1', vehicle: {} } } },
  );
  await useTripsStore.getState().startPayment('g1');
  await useTripsStore.getState().checkPayment('g1');

  expect(calls[0].url).toMatch(/\/v1\/public\/bookings\/g1\/payment$/);
  expect(calls[1].url).toMatch(/\/v1\/public\/bookings\/g1\/payment\/check$/);
  expect(headersOf(0)['X-Booking-Token']).toBe('guest-tok');
  expect(headersOf(1)['X-Booking-Token']).toBe('guest-tok');
  expect(headersOf(1).Authorization).toBeUndefined();
});

test('a failed start keeps the API error code', async () => {
  signIn();
  mockReplies({ status: 503, body: error('card_payments_off') });
  const result = await useTripsStore.getState().startPayment('b1');

  expect(result).toEqual({
    ok: false,
    code: 'card_payments_off',
    message: 'message for card_payments_off',
  });
});

test('check returns the booking from the API', async () => {
  signIn();
  mockReplies({
    status: 200,
    body: { data: { id: 'b1', status: 'confirmed', vehicle: {} } },
  });
  const booking = await useTripsStore.getState().checkPayment('b1');

  expect(booking.status).toBe('confirmed');
  expect(calls[0].url).toMatch(/\/payment\/check$/);
});

test('start errors: card off offers cash, 409s only reload', () => {
  expect(startErrorText('card_payments_off', 'x')).toMatch(/cash/);
  expect(startErrorText('nothing_to_pay', 'x')).toBeNull();
  expect(startErrorText('booking_status_changed', 'x')).toBeNull();
  expect(startErrorText('not_card_booking', 'Not a card trip')).toBe(
    'Not a card trip',
  );
});

test('sheet button and note follow mode and hold', () => {
  expect(sheetButtonLabel(SHEET)).toBe('Pay $123.45 CAD');
  expect(sheetNote(SHEET)).toBeNull();

  const hold = { ...SHEET, hold: true };
  expect(sheetButtonLabel(hold)).toBe('Reserve $123.45 CAD');
  expect(sheetNote(hold)).toMatch(/only reserved/);

  const setup = { ...SHEET, mode: 'setup' as const, amount: 0 };
  expect(sheetButtonLabel(setup)).toBe('Save card');
  expect(sheetNote(setup)).toBe('Nothing is charged now.');
});

test('timeline text adds amount and card, skips unknown types', () => {
  const at = '2026-12-12T10:00:00Z';
  expect(
    timelineText(
      {
        type: 'payment_received',
        by: 'system',
        at,
        data: { amount: 5000, card: 'Visa •••• 4242' },
      },
      'CAD',
    ),
  ).toBe('Payment received · $50.00 CAD · Visa •••• 4242');
  expect(timelineText({ type: 'refunded', by: 'office', at }, 'CAD')).toBe(
    'Refund sent',
  );
  expect(timelineText({ type: 'something_new', by: 'office', at }, 'CAD')).toBe(
    null,
  );
});

test('saved cards: card_in_use shows the API message', async () => {
  signIn();
  mockReplies(
    { status: 409, body: error('card_in_use') },
    { status: 200, body: { data: [] } },
  );
  const result = await useCardsStore.getState().removeCard('pm_1');

  expect(result).toEqual({ ok: false, message: 'message for card_in_use' });
  expect(calls[0].init.method).toBe('DELETE');
  expect(calls[0].url).toMatch(/\/v1\/customer\/me\/cards\/pm_1$/);
});
