import { create } from 'zustand';

/** What to open on the trip screen once it shows that booking. */
export type TripAction = {
  bookingId: string;
  /** The leg; without it the leg being driven (or the last one). */
  tripId: string | null;
  /** chat: a chat push · rate: the "trip finished" push. */
  kind: 'chat' | 'rate';
};

/** A push that arrived while the app was open: the in-app banner shows it. */
export type PushBanner = {
  /** notificationId, or the message id. */
  id: string;
  title: string;
  body: string;
  /** The push's data (strings only): event, screen, notificationId, ids. */
  data: Record<string, string>;
  /** Changes for every push, so the same one shown again restarts the timer. */
  at: number;
};

/**
 * What pushes ask the screens to do (see /docs/customer, "Notifications").
 * The push layer writes here; screens read it. No navigation library needed.
 */
type PushStoreState = {
  /** A tapped push with data.screen "booking": open this trip screen. */
  openTripId: string | null;
  /** Then, on that trip screen: open its chat or the rating sheet. */
  tripAction: TripAction | null;
  /** Last push about a booking, so an open trip screen reloads at once. */
  bookingUpdate: { bookingId: string; at: number } | null;
  /** Foreground push for the in-app banner (null = no banner). */
  banner: PushBanner | null;
  showBanner: (banner: Omit<PushBanner, 'at'>) => void;
  hideBanner: () => void;
  openTrip: (bookingId: string, action?: TripAction | null) => void;
  clearOpenTrip: () => void;
  clearTripAction: () => void;
  bookingChanged: (bookingId: string) => void;
};

export const usePushStore = create<PushStoreState>(set => ({
  openTripId: null,
  tripAction: null,
  bookingUpdate: null,
  banner: null,
  showBanner: banner => set({ banner: { ...banner, at: Date.now() } }),
  hideBanner: () => set({ banner: null }),
  openTrip: (bookingId, action = null) =>
    set({ openTripId: bookingId, tripAction: action }),
  clearOpenTrip: () => set({ openTripId: null }),
  clearTripAction: () => set({ tripAction: null }),
  bookingChanged: bookingId =>
    set({ bookingUpdate: { bookingId, at: Date.now() } }),
}));

/**
 * Opens what a push or a bell row points to (data.screen and its ids).
 * Returns false when there is nothing to open (screen "home" or unknown).
 */
export const openNotificationTarget = (
  data: Record<string, string | undefined>,
): boolean => {
  const bookingId = data.bookingId || null;
  const tripId = data.tripId || null;
  const screen = data.screen || null;
  if (!bookingId) {
    return false;
  }
  if (screen === 'chat') {
    // The booking first, then the chat of that leg on top of it.
    usePushStore
      .getState()
      .openTrip(bookingId, { bookingId, tripId, kind: 'chat' });
    return true;
  }
  if (screen === 'booking' || !screen) {
    usePushStore
      .getState()
      .openTrip(
        bookingId,
        data.event === 'customer.trip_completed'
          ? { bookingId, tripId, kind: 'rate' }
          : null,
      );
    return true;
  }
  return false;
};
