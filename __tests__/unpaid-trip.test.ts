import type { Booking } from '../src/store';
import { leftText } from '../src/screen/payments';
import { unpaidTrip } from '../src/screen/UnpaidTripCard';

const NOW = new Date('2026-12-30T12:00:00Z').getTime();
const booking = (
  id: string,
  minutes: number | null,
  patch: Partial<Booking> = {},
) =>
  ({
    id,
    status: 'awaiting_payment',
    payment: {
      action: 'pay',
      payBy:
        minutes === null ? null : new Date(NOW + minutes * 60000).toISOString(),
    },
    ...patch,
  } as Booking);

describe('unpaid booking on Home', () => {
  it('shows the one with the least time left', () => {
    const list = [booking('none', null), booking('b', 50), booking('a', 10)];
    expect(unpaidTrip(list, NOW)?.id).toBe('a');
  });

  it('leaves out paid bookings and bookings whose time is up', () => {
    const paid = booking('paid', 30, { status: 'confirmed' });
    expect(unpaidTrip([paid, booking('late', 0)], NOW)).toBeNull();
    expect(unpaidTrip([], NOW)).toBeNull();
  });

  it('still shows a booking without a deadline', () => {
    expect(unpaidTrip([booking('none', null)], NOW)?.id).toBe('none');
  });

  it('counts down in minutes and seconds within the hour', () => {
    expect(leftText(60 * 60000)).toBe('60:00 left');
    expect(leftText(42 * 60000 + 9000)).toBe('42:09 left');
  });
});
