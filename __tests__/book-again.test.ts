import { lastTrip } from '../src/screen/BookAgainCard';
import type { Booking } from '../src/store';

const trip = (id: string, status: string, pickupAt: string) =>
  ({ id, status, trips: [{ pickupAt }] } as unknown as Booking);

test('Book again offers the newest finished trip', () => {
  expect(
    lastTrip([
      trip('old', 'completed', '2026-11-01T10:00:00Z'),
      trip('new', 'completed', '2026-12-20T10:00:00Z'),
      trip('off', 'cancelled', '2026-12-25T10:00:00Z'),
    ])?.id,
  ).toBe('new');
  expect(lastTrip([])).toBeNull();
});
