/**
 * Which flight numbers a trip asks for. A pickup at an airport needs one (the
 * chauffeur follows the flight); a drop-off at an airport may have one.
 */
import { formatMoney } from '../../api';
import type { Price, Quote } from '../../store';
import { fullFlightNumber, isFlightNumber } from './airlines';
import type { PickedPlace } from '../PlaceSearchScreen';
import type { Draft } from './shared';

/** "Waterloo International Airport", also with a code: "… Airport (YKF)". */
const AIRPORT_NAME = /\b(airport|aéroport)\b(\s*\([A-Z]{3}\))?$/i;
/** An airport hotel or car park is no airport: nobody lands there. */
const NEAR_AIRPORT =
  /\b(hotel|inn|suites?|motel|parking|marriott|hilton|sheraton|westin|hyatt|holiday)\b/i;

export const looksLikeAirport = (address: string) => {
  const name = address.split(',')[0].trim();
  return (
    !NEAR_AIRPORT.test(name) &&
    (AIRPORT_NAME.test(name) || /^aéroport\b/i.test(name))
  );
};

export const isAirportPlace = (place: PickedPlace | null) =>
  place !== null &&
  (place.isAirport === true || looksLikeAirport(place.address));

export type FlightNeeds = {
  /** Landing before the pickup. */
  arrival: 'required' | 'optional' | null;
  /** Round trip: landing before the return pickup. */
  returnArrival: 'required' | 'optional' | null;
  /** Dropped off at the airport to catch a flight. */
  departure: 'optional' | null;
};

/**
 * The API only knows the airports of the office's list, so the place itself
 * counts too. What only the API calls an airport can be a hotel next to it.
 */
export const flightNeeds = (
  draft: Draft,
  airport: Quote['airport'],
): FlightNeeds => {
  const landing = (place: PickedPlace | null, known: boolean) => {
    if (isAirportPlace(place)) {
      return 'required' as const;
    }
    if (!known || !place) {
      return null;
    }
    return NEAR_AIRPORT.test(place.address) ? 'optional' : 'required';
  };
  return {
    arrival: landing(draft.pickup, Boolean(airport?.pickup)),
    returnArrival:
      draft.tripType === 'round_trip'
        ? landing(draft.dropoff, Boolean(airport?.returnPickup))
        : null,
    departure:
      draft.tripType !== 'hourly' && isAirportPlace(draft.dropoff)
        ? 'optional'
        : null,
  };
};

/** What stops the flight step; `missing` = nothing typed yet. */
export const flightProblem = (
  draft: Draft,
  needs: FlightNeeds,
): { text: string; missing: boolean } | null => {
  const fields = [
    { need: needs.arrival, airline: draft.airline, value: draft.flight },
    {
      need: needs.returnArrival,
      airline: draft.returnAirline,
      value: draft.returnFlight,
    },
    {
      need: needs.departure,
      airline: draft.departureAirline,
      value: draft.departureFlight,
    },
  ].filter(field => field.need !== null);
  if (
    fields.some(
      ({ airline, value }) => value.trim() && !isFlightNumber(airline, value),
    )
  ) {
    return {
      text: 'Choose the airline and enter the flight number, like AC 123.',
      missing: false,
    };
  }
  return fields.some(({ need, value }) => need === 'required' && !value.trim())
    ? {
        text: 'Enter your flight number to continue.',
        missing: true,
      }
    : null;
};

/**
 * Meet & Greet: "priced" where the API adds its fee, "request" at any other
 * airport where the customer lands (the office confirms it).
 */
export const meetGreetKind = (
  needs: FlightNeeds,
  airport: Quote['airport'],
): 'priced' | 'request' | null =>
  airport?.pickup
    ? 'priced'
    : needs.arrival || needs.returnArrival
    ? 'request'
    : null;

export const wantsMeetGreet = (
  draft: Draft,
  kind: ReturnType<typeof meetGreetKind>,
) =>
  kind === 'priced'
    ? draft.meetGreet
    : kind === 'request' && draft.meetGreetRequest;

/**
 * The office's Meet & Greet fee on top of a price the API sent without it, in
 * its place above the tax. The API charges only its own total.
 */
export const withMeetGreetFee = (price: Price, fee: number): Price => {
  if (fee <= 0) {
    return price;
  }
  const line = {
    code: 'meet_greet',
    label: 'Meet & Greet',
    quantity: 1,
    amount: fee,
  } as Price['lines'][number];
  const tax = price.lines.findIndex(item => item.code.startsWith('tax'));
  const at = tax < 0 ? price.lines.length : tax;
  return {
    ...price,
    lines: [...price.lines.slice(0, at), line, ...price.lines.slice(at)],
    total: price.total + fee,
  };
};

/** Meet & Greet needs the name the chauffeur holds up. */
export const signProblem = (
  draft: Draft,
  kind: ReturnType<typeof meetGreetKind>,
): { text: string; missing: boolean } | null =>
  wantsMeetGreet(draft, kind) && !draft.nameSign.trim()
    ? { text: 'Enter the name for the sign to continue.', missing: true }
    : null;

/**
 * The note of the booking. The API has a flight field for pickups at the
 * airports it knows; every other flight reaches the chauffeur in the note.
 */
export const notesWithFlights = (
  draft: Draft,
  needs: FlightNeeds,
  airport: Quote['airport'],
  meetGreetFee = 0,
): string | null => {
  const line = (label: string, number: string, airline: string) =>
    number.trim()
      ? `${label}: ${[fullFlightNumber(airline, number), airline.trim()]
          .filter(Boolean)
          .join(' · ')}`
      : null;
  const sign = draft.nameSign.trim();
  const isRequested =
    meetGreetKind(needs, airport) === 'request' && draft.meetGreetRequest;
  return (
    [
      isRequested
        ? `Meet & Greet requested${
            meetGreetFee > 0
              ? ` (${formatMoney(meetGreetFee)} not charged yet)`
              : ''
          }${sign ? `, name sign: ${sign}` : ''}`
        : null,
      needs.arrival && !airport?.pickup
        ? line('Arriving flight', draft.flight, draft.airline)
        : null,
      needs.departure
        ? line(
            'Departing flight',
            draft.departureFlight,
            draft.departureAirline,
          )
        : null,
      needs.returnArrival && !airport?.returnPickup
        ? line('Return flight', draft.returnFlight, draft.returnAirline)
        : null,
      draft.notes.trim() || null,
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1000) || null
  );
};
