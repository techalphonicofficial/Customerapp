/**
 * The Profile tab (see /docs/customer, section 14): the top card, saved
 * places, the default way to pay, notification choices, receipts, promo
 * codes, the FAQ and deleting the account. Signed-in customers only,
 * except the FAQ.
 */
import { create } from 'zustand';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import type { Place, SavedAddress } from './bookingTypes';
import { useAuthStore } from './useAuthStore';
import { useBookingStore } from './useBookingStore';

export type ProfileSummary = {
  completedTrips: number;
  /** Cents: promo codes + refunds on trips that went ahead. */
  totalSaved: number;
  saved: { promoCodes: number; refunds: number };
};

export type PayMethod = 'cash' | 'card' | 'in_car' | 'invoice';
export type Channel = 'push' | 'email' | 'sms';

export type Preferences = {
  defaultPaymentMethod: PayMethod | null;
  notifications: { important: Channel[]; other: Channel[]; chosen: boolean };
  /** What this customer may choose now: show only these. */
  choices: { paymentMethods: PayMethod[]; channels: Channel[] };
};

export type ReceiptRow = {
  id: string;
  number: string | null;
  type: 'one_way' | 'round_trip' | 'hourly';
  status: string;
  pickupAt: string;
  from: string | null;
  to: string | null;
  vehicle: string | null;
  paymentMethod: PayMethod;
  card: string | null;
  total: number | null;
  paid: number;
  refunded: number;
  cancellationFee: number | null;
  promo: { code: string; discount: number } | null;
  receiptPath: string;
};

export type AvailablePromo = {
  code: string;
  title: string;
  offer: string;
  endsAt: string | null;
  terms: string[];
  usesLeft: number | null;
};

export type UsedPromo = {
  code: string;
  bookingId: string;
  number: string | null;
  pickupAt: string;
  discount: number;
  status: string;
  /** false = that trip was cancelled, the code was given back. */
  counts: boolean;
};

export type Faq = { id: string; question: string; answer: string };

export type PlaceInput = Place & {
  kind: 'home' | 'work' | 'other';
  label: string;
};

export type Result<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; code: string | null; message: string };

const fail = (err: unknown, fallback: string) => ({
  ok: false as const,
  code: err instanceof ApiError ? err.code ?? null : null,
  message: err instanceof Error && err.message ? err.message : fallback,
});

type Loadable<T> = { data: T; isLoading: boolean; error: string | null };

type ProfileStoreState = {
  summary: ProfileSummary | null;
  preferences: Loadable<Preferences | null>;
  receipts: Loadable<ReceiptRow[]> & {
    nextCursor: string | null;
    isLoaded: boolean;
  };
  promos: Loadable<{ available: AvailablePromo[]; used: UsedPromo[] } | null>;
  faqs: Loadable<Faq[]>;
  places: Loadable<SavedAddress[]>;

  fetchSummary: () => Promise<void>;
  fetchPreferences: () => Promise<void>;
  /** Send only what changed. */
  savePreferences: (
    patch: Partial<{
      defaultPaymentMethod: PayMethod | null;
      notifications: { important: Channel[]; other: Channel[] };
    }>,
  ) => Promise<Result>;
  fetchReceipts: (more?: boolean) => Promise<void>;
  /** POST …/email-receipt: where it was sent. */
  emailReceipt: (bookingId: string) => Promise<Result<string>>;
  fetchPromos: () => Promise<void>;
  fetchFaqs: () => Promise<void>;
  fetchPlaces: () => Promise<void>;
  addPlace: (place: PlaceInput) => Promise<Result>;
  updatePlace: (id: string, patch: Partial<PlaceInput>) => Promise<Result>;
  removePlace: (id: string) => Promise<Result>;
  /** DELETE /v1/customer/me, then the tokens are gone (signed out). */
  deleteAccount: () => Promise<Result>;
  reset: () => void;
};

const idle = <T>(data: T): Loadable<T> => ({
  data,
  isLoading: false,
  error: null,
});

const INITIAL = {
  summary: null,
  preferences: idle<Preferences | null>(null),
  receipts: { ...idle<ReceiptRow[]>([]), nextCursor: null, isLoaded: false },
  promos: idle<{ available: AvailablePromo[]; used: UsedPromo[] } | null>(null),
  faqs: idle<Faq[]>([]),
  places: idle<SavedAddress[]>([]),
};

const signedIn = () => useAuthStore.getState().isAuthenticated;

/** The trip form shows the saved places too: keep it in step. */
const refreshTripFormPlaces = () =>
  useBookingStore
    .getState()
    .fetchPlaces()
    .catch(() => {});

export const useProfileStore = create<ProfileStoreState>((set, get) => ({
  ...INITIAL,

  fetchSummary: async () => {
    if (!signedIn()) {
      return;
    }
    try {
      const response = await apiClient.get<{ data: ProfileSummary }>(
        ENDPOINTS.ME.SUMMARY,
      );
      set({ summary: response.data });
    } catch {
      // The card simply stays without numbers.
    }
  },

  fetchPreferences: async () => {
    if (!signedIn()) {
      return;
    }
    set(state => ({
      preferences: { ...state.preferences, isLoading: true, error: null },
    }));
    try {
      const response = await apiClient.get<{ data: Preferences }>(
        ENDPOINTS.ME.PREFERENCES,
      );
      set({ preferences: idle(response.data) });
    } catch (err: unknown) {
      set(state => ({
        preferences: {
          ...state.preferences,
          isLoading: false,
          error: fail(err, 'Could not load your settings.').message,
        },
      }));
    }
  },

  savePreferences: async patch => {
    try {
      const response = await apiClient.patch<{ data: Preferences }>(
        ENDPOINTS.ME.PREFERENCES,
        patch,
      );
      set({ preferences: idle(response.data) });
      return { ok: true, data: undefined };
    } catch (err: unknown) {
      return fail(err, 'Could not save. Please try again.');
    }
  },

  fetchReceipts: async (more = false) => {
    const current = get().receipts;
    if (!signedIn() || current.isLoading || (more && !current.nextCursor)) {
      return;
    }
    set({ receipts: { ...current, isLoading: true, error: null } });
    try {
      const response = await apiClient.get<{
        data: ReceiptRow[];
        nextCursor: string | null;
      }>(ENDPOINTS.ME.RECEIPTS, {
        params: { limit: 20, cursor: more ? current.nextCursor : undefined },
      });
      set(state => ({
        receipts: {
          data: more
            ? [...state.receipts.data, ...response.data]
            : response.data,
          nextCursor: response.nextCursor,
          isLoading: false,
          isLoaded: true,
          error: null,
        },
      }));
    } catch (err: unknown) {
      set(state => ({
        receipts: {
          ...state.receipts,
          isLoading: false,
          isLoaded: true,
          error: fail(err, 'Could not load your receipts.').message,
        },
      }));
    }
  },

  emailReceipt: async bookingId => {
    try {
      const response = await apiClient.post<{
        data: { to: string; sent: boolean };
      }>(`${ENDPOINTS.BOOKINGS}/${bookingId}/email-receipt`);
      return { ok: true, data: response.data.to };
    } catch (err: unknown) {
      return fail(err, 'Could not send the receipt.');
    }
  },

  fetchPromos: async () => {
    if (!signedIn()) {
      return;
    }
    set(state => ({
      promos: { ...state.promos, isLoading: true, error: null },
    }));
    try {
      const response = await apiClient.get<{
        data: { available: AvailablePromo[]; used: UsedPromo[] };
      }>(ENDPOINTS.ME.PROMOS);
      set({ promos: idle(response.data) });
    } catch (err: unknown) {
      set(state => ({
        promos: {
          ...state.promos,
          isLoading: false,
          error: fail(err, 'Could not load your codes.').message,
        },
      }));
    }
  },

  fetchFaqs: async () => {
    set(state => ({ faqs: { ...state.faqs, isLoading: true, error: null } }));
    try {
      const response = await apiClient.get<{ data: Faq[] }>(
        ENDPOINTS.PUBLIC.FAQS,
        { params: { for: 'customer' }, token: null },
      );
      set({ faqs: idle(response.data) });
    } catch (err: unknown) {
      set(state => ({
        faqs: {
          ...state.faqs,
          isLoading: false,
          error: fail(err, 'Could not load the questions.').message,
        },
      }));
    }
  },

  fetchPlaces: async () => {
    if (!signedIn()) {
      return;
    }
    set(state => ({
      places: { ...state.places, isLoading: true, error: null },
    }));
    try {
      const response = await apiClient.get<{ data: SavedAddress[] }>(
        ENDPOINTS.ME.ADDRESSES,
      );
      set({ places: idle(response.data) });
    } catch (err: unknown) {
      set(state => ({
        places: {
          ...state.places,
          isLoading: false,
          error: fail(err, 'Could not load your places.').message,
        },
      }));
    }
  },

  addPlace: async place => {
    try {
      await apiClient.post(ENDPOINTS.ME.ADDRESSES, place);
      await get().fetchPlaces();
      refreshTripFormPlaces();
      return { ok: true, data: undefined };
    } catch (err: unknown) {
      return fail(err, 'Could not save the place.');
    }
  },

  updatePlace: async (id, patch) => {
    try {
      await apiClient.patch(`${ENDPOINTS.ME.ADDRESSES}/${id}`, patch);
      await get().fetchPlaces();
      refreshTripFormPlaces();
      return { ok: true, data: undefined };
    } catch (err: unknown) {
      return fail(err, 'Could not save the place.');
    }
  },

  removePlace: async id => {
    try {
      await apiClient.delete(`${ENDPOINTS.ME.ADDRESSES}/${id}`);
      set(state => ({
        places: {
          ...state.places,
          data: state.places.data.filter(place => place.id !== id),
        },
      }));
      refreshTripFormPlaces();
      return { ok: true, data: undefined };
    } catch (err: unknown) {
      return fail(err, 'Could not remove the place.');
    }
  },

  deleteAccount: async () => {
    try {
      await apiClient.delete(ENDPOINTS.ME.PROFILE);
      // Every device is signed out on the server: forget the tokens here.
      useAuthStore.getState().clearSession();
      return { ok: true, data: undefined };
    } catch (err: unknown) {
      return fail(err, 'Could not delete your account.');
    }
  },

  reset: () => set(INITIAL),
}));

// Never show one account's profile to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useProfileStore.getState().reset();
  }
});
