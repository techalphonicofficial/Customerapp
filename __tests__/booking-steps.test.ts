import { useAuthStore, useBookingStore, useTripsStore } from '../src/store';
import { quoteKeyOf } from '../src/store/useBookingStore';
import {
  buildQuoteRequest,
  Draft,
  quoteErrorStep,
} from '../src/screen/booking/shared';

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];

/** Each item: a reply, or 'network' for a request that never gets an answer. */
const mockFetch = (
  ...replies: ({ status: number; body: unknown } | 'network')[]
) => {
  calls = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const reply = replies[calls.length];
    calls.push({ url, init });
    if (reply === 'network') {
      throw new TypeError('Network request failed');
    }
    return {
      ok: reply.status < 400,
      status: reply.status,
      headers: { get: () => 'application/json' },
      json: async () => reply.body,
    };
  }) as unknown as typeof fetch;
};

const PLACE = { address: 'A', lat: 43.6, lng: -79.4, country: 'CA' as const };

const draft = (patch: Partial<Draft> = {}): Draft => ({
  tripType: 'one_way',
  airportCode: null,
  airportDirection: 'from',
  pickup: { ...PLACE, isAirport: true },
  dropoff: { ...PLACE, address: 'B' },
  stops: [{ ...PLACE, address: 'S' }],
  pickupAt: '2026-12-20T14:30:00Z',
  returnAt: null,
  hours: 3,
  passengers: 2,
  suitcases: 1,
  carryOns: 0,
  seats: { infant: 1, toddler: 0, booster: 1 },
  meetGreet: true,
  gratuity: { kind: 'bps', bps: 1500 },
  customTip: '',
  flight: '',
  airline: '',
  returnFlight: '',
  departureFlight: '',
  meetGreetRequest: false,
  departureAirline: '',
  returnAirline: '',
  nameSign: '',
  notes: '',
  forSomeoneElse: false,
  contact: { name: '', phone: '', email: '' },
  paymentMethod: null,
  companyRef: '',
  acceptTerms: false,
  ...patch,
});

beforeEach(() => {
  useAuthStore.getState().clearSession();
  useTripsStore.setState({ guestTrips: [] });
  useBookingStore.getState().clearQuote();
});

test('the quote request has stops, seats, gratuity and the promo code', () => {
  expect(buildQuoteRequest(draft(), 'WELCOME10')).toEqual({
    type: 'one_way',
    pickup: PLACE,
    dropoff: { ...PLACE, address: 'B' },
    stops: [{ ...PLACE, address: 'S' }],
    pickupAt: '2026-12-20T14:30:00Z',
    passengers: 2,
    suitcases: 1,
    carryOns: 0,
    childSeats: 2,
    meetGreet: true,
    gratuity: { bps: 1500 },
    promoCode: 'WELCOME10',
  });
});

test('hourly trips send hours and no drop-off or stops; custom tip is cents', () => {
  const request = buildQuoteRequest(
    draft({
      tripType: 'hourly',
      hours: 4,
      gratuity: { kind: 'custom' },
      customTip: '12.50',
    }),
    null,
  );
  expect(request).toMatchObject({ type: 'hourly', hours: 4 });
  expect(request?.dropoff).toBeUndefined();
  expect(request?.stops).toBeUndefined();
  expect(request?.gratuity).toEqual({ amount: 1250 });
});

test('quote errors go back to the step with the wrong value', () => {
  expect(quoteErrorStep('pickup_in_past', [])).toBe('when');
  expect(quoteErrorStep('hours_too_short', [])).toBe('when');
  expect(quoteErrorStep('no_route', [])).toBe('where');
  expect(quoteErrorStep('validation_failed', ['dropoff.lat'])).toBe('where');
  expect(quoteErrorStep('validation_failed', ['passengers'])).toBe('when');
  expect(quoteErrorStep('too_many_child_seats', [])).toBe('extras');
  expect(quoteErrorStep('rate_limited', [])).toBeNull();
});

test('a quote remembers which request it answers; errors keep their code', async () => {
  const request = buildQuoteRequest(draft(), null)!;
  mockFetch(
    {
      status: 200,
      body: {
        quoteId: 'q1',
        expiresAt: '2026-12-20T10:00:00Z',
        airport: { pickup: true, returnPickup: false },
        options: [],
      },
    },
    { status: 400, body: { error: { code: 'pickup_in_past', message: 'm' } } },
  );
  const ok = await useBookingStore.getState().requestQuote(request);
  expect(ok.ok).toBe(true);
  expect(JSON.parse(calls[0].init.body as string).stops).toEqual([
    { ...PLACE, address: 'S' },
  ]);
  expect(useBookingStore.getState().quoteKey).toBe(quoteKeyOf(request));

  const failed = await useBookingStore.getState().requestQuote(request);
  expect(failed).toMatchObject({ ok: false, code: 'pickup_in_past' });
  // The last good quote stays.
  expect(useBookingStore.getState().quote?.quoteId).toBe('q1');
});

test('a booking without an answer is sent once more with the same body', async () => {
  useAuthStore.setState({ isAuthenticated: false });
  mockFetch('network', {
    status: 201,
    body: { data: { id: 'b1' }, guestToken: 't1' },
  });
  const body = {
    quoteId: 'quote-1',
    vehicleId: 'vehicle-1',
    paymentMethod: 'invoice' as const,
    childSeats: [],
    flight: null,
    returnFlight: null,
    nameSign: null,
    notes: null,
    companyRef: 'PO-7',
    acceptTerms: true as const,
    contact: { name: 'A', phone: '+14165550100', email: 'a@example.com' },
  };
  const result = await useBookingStore.getState().createBooking(body);
  expect(result).toEqual({ ok: true, booking: { id: 'b1' } });
  expect(calls).toHaveLength(2);
  expect(calls[1].init.body).toBe(calls[0].init.body);
  expect(JSON.parse(calls[1].init.body as string).companyRef).toBe('PO-7');
});
