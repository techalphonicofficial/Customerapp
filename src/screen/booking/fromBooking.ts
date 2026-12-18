/**
 * Fills the booking steps from a trip the customer already has
 * (guide 11e "Change the trip" and 11f "Book again").
 */
import type { Place } from '../../store';
import type { TripBooking } from '../../store/useTripsStore';
import type { PickedPlace } from '../PlaceSearchScreen';
import { Draft, SeatType } from './shared';

const toPicked = (place: Place | null | undefined): PickedPlace | null =>
  place
    ? {
        address: place.address,
        lat: place.lat,
        lng: place.lng,
        ...(place.country ? { country: place.country } : {}),
      }
    : null;

const legOf = (booking: TripBooking, leg: number) =>
  booking.trips.find(item => item.leg === leg) ?? null;

/** Seat counts from the booking's list; unknown seat types are left out. */
const seatsOf = (booking: TripBooking): Record<SeatType, number> => {
  const seats: Record<SeatType, number> = { infant: 0, toddler: 0, booster: 0 };
  (booking.childSeats ?? []).forEach(seat => {
    if (seat.type in seats && seat.count > 0) {
      seats[seat.type] += seat.count;
    }
  });
  return seats;
};

/** "12.50" for 1250 cents: only shows the amount the API sent. */
const centsText = (cents: number) => (cents / 100).toFixed(2);

/**
 * mode 'change': everything, with the times and the tip, so the new quote
 * can be compared with the old price. mode 'again': the trip without the
 * date, flight, name sign or note (a new trip, a new price).
 */
export const draftFromBooking = (
  base: Draft,
  booking: TripBooking,
  mode: 'change' | 'again',
): Draft => {
  const there = legOf(booking, 1) ?? booking.trips[0] ?? null;
  const back = legOf(booking, 2);
  const hourly = booking.type === 'hourly';
  const draft: Draft = {
    ...base,
    tripType: booking.type,
    pickup: toPicked(there?.pickup),
    dropoff: hourly ? null : toPicked(there?.dropoff),
    stops: hourly
      ? []
      : (there?.stops ?? [])
          .map(toPicked)
          .filter((stop): stop is PickedPlace => stop !== null),
    hours: hourly && booking.hours ? booking.hours : base.hours,
    passengers: booking.passengers || base.passengers,
    suitcases: booking.suitcases ?? 0,
    carryOns: booking.carryOns ?? 0,
    seats: seatsOf(booking),
    meetGreet: Boolean(booking.meetGreet),
  };
  if (mode === 'again') {
    return draft;
  }
  // The tip the booking has (cents); the API does not say if it was a percent.
  const tip = booking.price?.gratuity ?? 0;
  return {
    ...draft,
    pickupAt: there?.pickupAt ?? booking.pickupAt,
    returnAt: booking.type === 'round_trip' ? back?.pickupAt ?? null : null,
    gratuity: tip > 0 ? { kind: 'custom' } : { kind: 'none' },
    customTip: tip > 0 ? centsText(tip) : '',
    flight: there?.flight?.number ?? '',
    airline: there?.flight?.airline ?? '',
    returnFlight: back?.flight?.number ?? '',
    returnAirline: back?.flight?.airline ?? '',
    nameSign: booking.nameSign ?? '',
    notes: booking.notes ?? '',
  };
};
