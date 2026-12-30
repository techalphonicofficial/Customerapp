import {
  AIRLINES,
  findAirlines,
  fullFlightNumber,
  isFlightNumber,
} from '../src/screen/booking/airlines';
import {
  flightNeeds,
  flightProblem,
  looksLikeAirport,
  meetGreetKind,
  notesWithFlights,
  signProblem,
  withMeetGreetFee,
} from '../src/screen/booking/flights';
import type { Draft } from '../src/screen/booking/shared';

const at = (address: string, isAirport?: boolean) => ({
  address,
  lat: 43.6,
  lng: -79.4,
  isAirport,
});
const HOME = at('65 Front St W, Toronto, ON');
const PEARSON = at('Toronto Pearson International Airport', true);
const WATERLOO = at('Region of Waterloo International Airport (YKF), Breslau');
const KNOWN = { pickup: true, returnPickup: false };
const UNKNOWN = { pickup: false, returnPickup: false };

const draft = (patch: Partial<Draft>) =>
  ({
    tripType: 'one_way',
    pickup: HOME,
    dropoff: HOME,
    flight: '',
    airline: '',
    returnFlight: '',
    returnAirline: '',
    departureFlight: '',
    departureAirline: '',
    notes: '',
    nameSign: '',
    meetGreet: false,
    meetGreetRequest: false,
    ...patch,
  } as Draft);

test('an airport is told from a hotel or a street near it', () => {
  expect(looksLikeAirport(WATERLOO.address)).toBe(true);
  expect(looksLikeAirport('Billy Bishop Toronto City Airport')).toBe(true);
  expect(looksLikeAirport('Hilton Toronto Airport, Mississauga')).toBe(false);
  expect(looksLikeAirport('6750 Airport Rd, Mississauga')).toBe(false);
});

test('a pickup at the airport needs a flight number', () => {
  const trip = draft({ pickup: PEARSON });
  const needs = flightNeeds(trip, KNOWN);
  expect(needs).toEqual({
    arrival: 'required',
    returnArrival: null,
    departure: null,
  });
  expect(flightProblem(trip, needs)?.missing).toBe(true);
  expect(flightProblem({ ...trip, flight: 'AC' }, needs)?.missing).toBe(false);
  expect(flightProblem({ ...trip, flight: 'AC 123' }, needs)).toBeNull();
});

test('an airport the office does not list needs one too', () => {
  const trip = draft({ pickup: WATERLOO });
  expect(flightNeeds(trip, UNKNOWN).arrival).toBe('required');
});

test('a drop-off at the airport may have one', () => {
  const trip = draft({ dropoff: PEARSON });
  const needs = flightNeeds(trip, UNKNOWN);
  expect(needs.arrival).toBeNull();
  expect(needs.departure).toBe('optional');
  expect(flightProblem(trip, needs)).toBeNull();
});

test('a round trip to the airport needs the return flight', () => {
  const trip = draft({ tripType: 'round_trip', dropoff: PEARSON });
  const needs = flightNeeds(trip, { pickup: false, returnPickup: true });
  expect(needs.returnArrival).toBe('required');
  expect(flightProblem(trip, needs)?.missing).toBe(true);
});

test('a hotel next to the airport may skip it; other trips never ask', () => {
  const hotel = draft({ pickup: at('Sheraton Gateway Hotel, Mississauga') });
  expect(flightNeeds(hotel, KNOWN).arrival).toBe('optional');
  expect(flightNeeds(draft({}), UNKNOWN)).toEqual({
    arrival: null,
    returnArrival: null,
    departure: null,
  });
});

test('flights without an API field go in the note', () => {
  const known = draft({ pickup: PEARSON, flight: 'AC 123', notes: 'Gate 5' });
  expect(notesWithFlights(known, flightNeeds(known, KNOWN), KNOWN)).toBe(
    'Gate 5',
  );
  const other = draft({
    pickup: WATERLOO,
    dropoff: PEARSON,
    flight: 'WS 12',
    airline: 'WestJet',
    departureFlight: 'AC 9',
  });
  expect(notesWithFlights(other, flightNeeds(other, UNKNOWN), UNKNOWN)).toBe(
    'Arriving flight: WS 12 · WestJet\nDeparting flight: AC 9',
  );
  expect(notesWithFlights(draft({}), flightNeeds(draft({}), null), null)).toBe(
    null,
  );
});

test('the airline dropdown finds by name and code', () => {
  expect(findAirlines('')[0].name).toBe('Air Canada');
  expect(findAirlines('ac')[0].code).toBe('AC');
  expect(findAirlines('emir').map(item => item.code)).toEqual(['EK']);
  expect(new Set(AIRLINES.map(item => item.code)).size).toBe(AIRLINES.length);
});

test('the number gets the code of the chosen airline', () => {
  expect(fullFlightNumber('Air Canada', '123')).toBe('AC 123');
  expect(fullFlightNumber('Air Canada', 'ac 123')).toBe('AC 123');
  expect(fullFlightNumber('My Charter', '123')).toBe('123');
  expect(isFlightNumber('Air Canada', '8')).toBe(true);
  expect(isFlightNumber('', '123')).toBe(false);
  expect(isFlightNumber('', 'AC 123')).toBe(true);
  expect(isFlightNumber('Air Canada', 'AC')).toBe(false);
});

test('Meet & Greet is offered wherever the customer lands', () => {
  const kind = (patch: Partial<Draft>, airport: typeof KNOWN) =>
    meetGreetKind(flightNeeds(draft(patch), airport), airport);
  const DELHI = at('Indira Gandhi International Airport, New Delhi, India');
  expect(kind({ pickup: PEARSON }, KNOWN)).toBe('priced');
  expect(kind({ pickup: WATERLOO }, UNKNOWN)).toBe('request');
  expect(kind({ pickup: DELHI }, UNKNOWN)).toBe('request');
  expect(kind({ dropoff: PEARSON }, UNKNOWN)).toBeNull();
});

test('a requested Meet & Greet reaches the office in the note', () => {
  const trip = draft({
    pickup: WATERLOO,
    meetGreetRequest: true,
    nameSign: 'Mr Khan',
  });
  expect(notesWithFlights(trip, flightNeeds(trip, UNKNOWN), UNKNOWN)).toBe(
    'Meet & Greet requested, name sign: Mr Khan',
  );
  expect(notesWithFlights(trip, flightNeeds(trip, KNOWN), KNOWN)).toBeNull();
});

test('Meet & Greet needs a name for the sign', () => {
  const on = draft({ pickup: PEARSON, meetGreet: true });
  expect(signProblem(on, 'priced')?.missing).toBe(true);
  expect(signProblem({ ...on, nameSign: 'Mr Khan' }, 'priced')).toBeNull();
  expect(signProblem(draft({}), 'priced')).toBeNull();
  expect(
    signProblem(draft({ meetGreetRequest: true, nameSign: ' ' }), 'request'),
  ).not.toBeNull();
});

test('the Meet & Greet fee is added to a price that came without it', () => {
  const price = {
    lines: [
      { code: 'fare', label: 'Fare', quantity: 1, amount: 9415 },
      { code: 'tax_included', label: 'HST', quantity: 1, amount: 1083 },
    ],
    total: 9415,
  } as unknown as Parameters<typeof withMeetGreetFee>[0];
  const shown = withMeetGreetFee(price, 6500);
  expect(shown.total).toBe(15915);
  expect(shown.lines.map(line => line.code)).toEqual([
    'fare',
    'meet_greet',
    'tax_included',
  ]);
  expect(withMeetGreetFee(price, 0)).toBe(price);
});
