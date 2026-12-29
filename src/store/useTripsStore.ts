import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import { zustandMmkvStorage } from '../storage';
import { useAuthStore } from './useAuthStore';
import { withMediaUrls } from './useVehiclesStore';
import type {
  Booking,
  LiveAccess,
  TripRoute,
  PaymentSheetData,
  TripRating,
  TripTab,
} from './bookingTypes';

type TripList = {
  items: Booking[];
  nextCursor: string | null;
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;
};

/** Where a booking lives in the API: guests use the public path + token. */
export type BookingPath = {
  path: string;
  options: { token?: null; headers?: Record<string, string> };
};

type ActionResult =
  | { ok: true }
  | { ok: false; code: string | null; message: string };

/** Booking fields the trip screen needs that the shared type leaves out. */
export type BookingChangeState = {
  /** false → hide "Change trip". */
  allowed: boolean;
  until?: string | null;
  /** A change the office has not decided yet (newTotal in cents or null). */
  waitingForOffice: { newTotal: number | null } | null;
};

export type ChildSeat = {
  type: 'infant' | 'toddler' | 'booster';
  count: number;
};

/** A booking as GET …/bookings/{id} sends it (all extra fields optional). */
export type TripBooking = Booking & {
  childSeats?: ChildSeat[];
  meetGreet?: boolean;
  change?: BookingChangeState | null;
};

/** PATCH …/{id}/details: only what changed. */
export type BookingDetailsPatch = {
  notes?: string | null;
  nameSign?: string | null;
  flight?: { number: string; airline: string | null } | null;
  returnFlight?: { number: string; airline: string | null } | null;
};

/** POST …/{id}/change: the new quote, vehicle and seats. */
export type BookingChangeRequest = {
  quoteId: string;
  vehicleId: string;
  childSeats: ChildSeat[];
};

export type BookingResult =
  | { ok: true; booking: TripBooking }
  | { ok: false; code: string | null; message: string };

/** POST …/cancel-return. fee_changed carries the new fee (details.fee). */
export type CancelReturnResult =
  | { ok: true; booking: TripBooking }
  | { ok: false; code: string | null; message: string; fee: number | null };

export type StartPaymentResult =
  | { ok: true; sheet: PaymentSheetData }
  | { ok: false; code: string | null; message: string };

type TripsStoreState = {
  lists: Record<TripTab, TripList>;
  /** Guests have no list in the API: the phone remembers id + token. */
  guestTrips: { id: string; token: string }[];
  addGuestTrip: (id: string, token: string) => void;
  fetchTrips: (tab: TripTab, more?: boolean) => Promise<void>;
  fetchTrip: (id: string) => Promise<TripBooking>;
  /**
   * Reloads the open tab when the app comes back (trips booked by the
   * office show up); the other tabs reload when they are shown.
   */
  refreshTrips: (tab: TripTab) => void;
  /** PATCH …/details (flight, name sign, note). Never changes the price. */
  updateDetails: (
    id: string,
    patch: BookingDetailsPatch,
  ) => Promise<BookingResult>;
  /** POST …/change with a new quote. */
  changeTrip: (
    id: string,
    body: BookingChangeRequest,
  ) => Promise<BookingResult>;
  /** DELETE …/change ("Never mind"); 404 not_found = already decided. */
  withdrawChange: (id: string) => Promise<BookingResult>;
  /**
   * Firebase access to follow the car while a trip is live (guests too).
   * Throws ApiError: 503 live_tracking_off (hide the map), 400 not_live.
   */
  requestLive: (id: string) => Promise<LiveAccess>;
  /** The road of the live ride; with the car position also "8 min away". */
  loadRoute: (
    id: string,
    car: { lat: number; lng: number } | null,
  ) => Promise<TripRoute>;
  cancelTrip: (id: string, fee: number) => Promise<ActionResult>;
  /**
   * Round trip: cancel only the return (section 11d-2). Send the fee the
   * customer saw; 409 fee_changed gives the new one.
   */
  cancelReturn: (
    id: string,
    fee: number,
    reason: string | null,
  ) => Promise<CancelReturnResult>;
  acceptPrice: (id: string, total: number) => Promise<ActionResult>;
  /** POST …/payment: the data for the Stripe payment sheet. */
  startPayment: (
    id: string,
    stripeApiVersion?: string,
  ) => Promise<StartPaymentResult>;
  /** POST …/payment/check: call it every time the sheet closes. */
  checkPayment: (id: string) => Promise<Booking>;
  /** Customer or guest path of a booking, for its chat and receipt. */
  bookingPath: (id: string) => BookingPath;
  /** POST …/trips/{tripId}/rating. Throws ApiError (409 rating_closed). */
  rateTrip: (
    id: string,
    tripId: string,
    stars: number,
    comment: string | null,
  ) => Promise<TripRating>;
  resetLists: () => void;
};

const EMPTY_LIST: TripList = {
  items: [],
  nextCursor: null,
  isLoading: false,
  isLoaded: false,
  error: null,
};

const emptyLists = (): Record<TripTab, TripList> => ({
  upcoming: EMPTY_LIST,
  completed: EMPTY_LIST,
  cancelled: EMPTY_LIST,
});

const resolveBooking = <T extends Booking>(booking: T): T => ({
  ...booking,
  vehicle: withMediaUrls(booking.vehicle),
});

const tabOf = (booking: Booking): TripTab => {
  if (booking.status === 'completed') {
    return 'completed';
  }
  return booking.status === 'cancelled' || booking.status === 'declined'
    ? 'cancelled'
    : 'upcoming';
};

// Bumped by resetLists so answers already on their way are dropped.
let listGeneration = 0;

export const useTripsStore = create<TripsStoreState>()(
  persist(
    (set, get) => {
      const patchList = (tab: TripTab, patch: Partial<TripList>) =>
        set(state => ({
          lists: { ...state.lists, [tab]: { ...state.lists[tab], ...patch } },
        }));

      const pathFor = (id: string): BookingPath => {
        const guest = get().guestTrips.find(trip => trip.id === id);
        return guest && !useAuthStore.getState().isAuthenticated
          ? {
              path: `${ENDPOINTS.PUBLIC.BOOKINGS}/${id}`,
              options: {
                token: null,
                headers: { 'X-Booking-Token': guest.token },
              },
            }
          : { path: `${ENDPOINTS.BOOKINGS}/${id}`, options: {} };
      };

      const runAction = async (
        id: string,
        action: string,
        body: unknown,
      ): Promise<ActionResult> => {
        const { path, options } = pathFor(id);
        try {
          await apiClient.post(`${path}/${action}`, body, options);
          // An action can move a trip to another tab.
          get().resetLists();
          return { ok: true };
        } catch (err: unknown) {
          return {
            ok: false,
            code: err instanceof ApiError ? err.code ?? null : null,
            message:
              err instanceof Error ? err.message : 'Something went wrong.',
          };
        }
      };

      const runBookingCall = async (
        call: () => Promise<{ data: TripBooking }>,
      ): Promise<BookingResult> => {
        try {
          const response = await call();
          // The trip may move to another tab or show another time.
          get().resetLists();
          return { ok: true, booking: resolveBooking(response.data) };
        } catch (err: unknown) {
          return {
            ok: false,
            code: err instanceof ApiError ? err.code ?? null : null,
            message:
              err instanceof Error ? err.message : 'Something went wrong.',
          };
        }
      };

      const loadGuestTrips = async (tab: TripTab) => {
        const results = await Promise.all(
          get().guestTrips.map(trip =>
            get()
              .fetchTrip(trip.id)
              .catch((err: unknown) => err as Error),
          ),
        );
        const trips = results.filter(
          (r): r is Booking => !(r instanceof Error),
        );
        if (results.length > 0 && trips.length === 0) {
          throw results[0];
        }
        return trips.filter(trip => tabOf(trip) === tab);
      };

      return {
        lists: emptyLists(),
        guestTrips: [],

        addGuestTrip: (id, token) => {
          set(state => ({
            guestTrips: [
              { id, token },
              ...state.guestTrips.filter(trip => trip.id !== id),
            ],
          }));
          get().resetLists();
        },

        fetchTrips: async (tab, more = false) => {
          const current = get().lists[tab];
          if (current.isLoading || (more && !current.nextCursor)) {
            return;
          }
          const generation = listGeneration;
          patchList(tab, { isLoading: true, error: null });
          try {
            let items: Booking[];
            let nextCursor: string | null = null;
            if (useAuthStore.getState().isAuthenticated) {
              const response = await apiClient.get<{
                data: Booking[];
                nextCursor: string | null;
              }>(ENDPOINTS.BOOKINGS, {
                params: {
                  tab,
                  limit: 20,
                  cursor: more ? current.nextCursor : undefined,
                },
              });
              items = response.data.map(resolveBooking);
              nextCursor = response.nextCursor;
            } else {
              items = await loadGuestTrips(tab);
            }
            if (generation !== listGeneration) {
              return;
            }
            patchList(tab, {
              items: more ? [...current.items, ...items] : items,
              nextCursor,
              isLoading: false,
              isLoaded: true,
            });
          } catch (err: unknown) {
            if (generation !== listGeneration) {
              return;
            }
            patchList(tab, {
              isLoading: false,
              isLoaded: true,
              error:
                err instanceof Error ? err.message : 'Could not load trips.',
            });
          }
        },

        fetchTrip: async id => {
          const { path, options } = pathFor(id);
          const response = await apiClient.get<{ data: TripBooking }>(
            path,
            options,
          );
          return resolveBooking(response.data);
        },

        refreshTrips: tab => {
          set(state => ({
            lists: {
              upcoming: { ...state.lists.upcoming, isLoaded: false },
              completed: { ...state.lists.completed, isLoaded: false },
              cancelled: { ...state.lists.cancelled, isLoaded: false },
              [tab]: state.lists[tab],
            },
          }));
          get().fetchTrips(tab);
        },

        updateDetails: (id, patch) => {
          const { path, options } = pathFor(id);
          return runBookingCall(() =>
            apiClient.patch<{ data: TripBooking }>(
              `${path}/details`,
              patch,
              options,
            ),
          );
        },

        changeTrip: (id, body) => {
          const { path, options } = pathFor(id);
          return runBookingCall(() =>
            apiClient.post<{ data: TripBooking }>(
              `${path}/change`,
              body,
              options,
            ),
          );
        },

        withdrawChange: id => {
          const { path, options } = pathFor(id);
          return runBookingCall(() =>
            apiClient.delete<{ data: TripBooking }>(`${path}/change`, options),
          );
        },

        requestLive: async id => {
          const { path, options } = pathFor(id);
          const response = await apiClient.post<{ data: LiveAccess }>(
            `${path}/live`,
            undefined,
            options,
          );
          return response.data;
        },

        loadRoute: async (id, car) => {
          const { path, options } = pathFor(id);
          const query = car ? `?lat=${car.lat}&lng=${car.lng}` : '';
          const response = await apiClient.get<{ data: TripRoute }>(
            `${path}/route${query}`,
            options,
          );
          return response.data;
        },

        cancelTrip: (id, fee) => runAction(id, 'cancel', { fee }),

        cancelReturn: async (id, fee, reason) => {
          const { path, options } = pathFor(id);
          try {
            const response = await apiClient.post<{ data: TripBooking }>(
              `${path}/cancel-return`,
              { fee, reason },
              options,
            );
            // The booking may now show other money in My trips.
            get().resetLists();
            return { ok: true, booking: resolveBooking(response.data) };
          } catch (err: unknown) {
            const details =
              err instanceof ApiError
                ? (err.data as { error?: { details?: { fee?: unknown } } })
                    ?.error?.details
                : undefined;
            return {
              ok: false,
              code: err instanceof ApiError ? err.code ?? null : null,
              message:
                err instanceof Error ? err.message : 'Something went wrong.',
              fee: typeof details?.fee === 'number' ? details.fee : null,
            };
          }
        },
        acceptPrice: (id, total) => runAction(id, 'accept-price', { total }),

        startPayment: async (id, stripeApiVersion) => {
          const { path, options } = pathFor(id);
          try {
            const response = await apiClient.post<{ data: PaymentSheetData }>(
              `${path}/payment`,
              stripeApiVersion ? { stripeApiVersion } : {},
              options,
            );
            return { ok: true, sheet: response.data };
          } catch (err: unknown) {
            return {
              ok: false,
              code: err instanceof ApiError ? err.code ?? null : null,
              message:
                err instanceof Error
                  ? err.message
                  : 'Could not open the payment.',
            };
          }
        },

        checkPayment: async id => {
          const { path, options } = pathFor(id);
          const response = await apiClient.post<{ data: Booking }>(
            `${path}/payment/check`,
            undefined,
            options,
          );
          // Paying can move the trip (for example out of "Waiting for payment").
          get().resetLists();
          return resolveBooking(response.data);
        },

        bookingPath: id => pathFor(id),

        rateTrip: async (id, tripId, stars, comment) => {
          const { path, options } = pathFor(id);
          const response = await apiClient.post<{ data: TripRating }>(
            `${path}/trips/${tripId}/rating`,
            { stars, comment },
            options,
          );
          return response.data;
        },

        resetLists: () => {
          listGeneration += 1;
          set({ lists: emptyLists() });
        },
      };
    },
    {
      name: 'guest-trips-storage',
      storage: createJSONStorage(() => zustandMmkvStorage),
      partialize: state => ({ guestTrips: state.guestTrips }),
    },
  ),
);

// Never show one account's trips to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useTripsStore.getState().resetLists();
  }
});
