import { useAuthStore, useBookingStore, useTripsStore } from '../src/store';
import { getAuthToken, setAuthToken } from '../src/api';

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
const error = (code: string, details?: object) => ({
  error: { code, message: `message for ${code}`, details },
});

const REQUEST = {
  quoteId: 'quote-1',
  vehicleId: 'vehicle-1',
  paymentMethod: 'cash' as const,
  childSeats: [],
  flight: { airline: null, number: 'AC 123' },
  returnFlight: null,
  nameSign: null,
  notes: null,
  acceptTerms: true as const,
};
const CONTACT = { name: 'A', phone: '+14165550100', email: 'a@example.com' };

const signIn = () => {
  useAuthStore.setState({ isAuthenticated: true, refreshToken: 'refresh-1' });
  setAuthToken('access-1');
};

beforeEach(() => {
  useAuthStore.getState().clearSession();
  useTripsStore.setState({ guestTrips: [] });
  useBookingStore.setState({ airports: [] });
});

test('signed-in customers book on the customer API with their token', async () => {
  signIn();
  mockReplies({ status: 201, body: { data: { id: 'b1' } } });
  const result = await useBookingStore.getState().createBooking(REQUEST);

  expect(result).toEqual({ ok: true, booking: { id: 'b1' } });
  expect(calls[0].url).toMatch(/\/v1\/customer\/bookings$/);
  expect(headersOf(0).Authorization).toBe('Bearer access-1');
  expect(JSON.parse(calls[0].init.body as string)).toEqual(REQUEST);
});

test('an expired token is renewed and the same booking is sent again', async () => {
  signIn();
  mockReplies(
    { status: 401, body: error('token_expired') },
    {
      status: 200,
      body: {
        accessToken: 'access-2',
        refreshToken: 'refresh-2',
        expiresIn: 900,
        account: { id: 'a1' },
        nextStep: 'ready',
      },
    },
    { status: 201, body: { data: { id: 'b1' } } },
  );
  const result = await useBookingStore.getState().createBooking(REQUEST);

  expect(result.ok).toBe(true);
  expect(calls[1].url).toMatch(/auth\/refresh$/);
  expect(headersOf(2).Authorization).toBe('Bearer access-2');
  expect(calls[2].init.body).toBe(calls[0].init.body);
  expect(getAuthToken()).toBe('access-2');
});

test('guests book on the public API and the phone keeps the guest token', async () => {
  mockReplies({
    status: 201,
    body: { data: { id: 'b2' }, guestToken: 'guest-token' },
  });
  await useBookingStore
    .getState()
    .createBooking({ ...REQUEST, contact: CONTACT });

  expect(calls[0].url).toMatch(/\/v1\/public\/bookings$/);
  expect(headersOf(0).Authorization).toBeUndefined();
  expect(useTripsStore.getState().guestTrips).toEqual([
    { id: 'b2', token: 'guest-token' },
  ]);
});

test('guest_booking_off reaches the screen as a code', async () => {
  mockReplies({ status: 403, body: error('guest_booking_off') });
  const result = await useBookingStore
    .getState()
    .createBooking({ ...REQUEST, contact: CONTACT });

  expect(result).toMatchObject({ ok: false, errorCode: 'guest_booking_off' });
  expect(useTripsStore.getState().guestTrips).toEqual([]);
});

test('validation errors name the fields', async () => {
  mockReplies({
    status: 400,
    body: error('validation_failed', { 'contact.phone': 'Too short' }),
  });
  const result = await useBookingStore.getState().createBooking(REQUEST);

  expect(result).toMatchObject({ ok: false, message: 'Please check: phone.' });
});

test('airports load, and a failure can be retried', async () => {
  const airport = {
    code: 'YYZ',
    name: 'Toronto Pearson International Airport',
    country: 'CA',
    lat: 43.6835,
    lng: -79.6141,
  };
  mockReplies(
    { status: 500, body: error('server_error') },
    { status: 200, body: { data: [airport] } },
  );
  await useBookingStore.getState().fetchAirports();
  expect(useBookingStore.getState().airportsError).toBeTruthy();

  await useBookingStore.getState().fetchAirports();
  expect(calls[1].url).toMatch(/\/v1\/public\/airports$/);
  expect(useBookingStore.getState().airports).toEqual([airport]);
  expect(useBookingStore.getState().airportsError).toBeNull();
});
