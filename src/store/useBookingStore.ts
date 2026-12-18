import { create } from 'zustand';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import { useAuthStore } from './useAuthStore';
import { useTripsStore } from './useTripsStore';
import { withMediaUrls } from './useVehiclesStore';
import type {
  Airport,
  Booking,
  BookingContact,
  BookingPaymentMethod,
  FlightInfo,
  Place,
  Quote,
  QuoteRequest,
  SavedAddress,
} from './bookingTypes';

export type CreateBookingRequest = {
  quoteId: string;
  vehicleId: string;
  paymentMethod: BookingPaymentMethod;
  childSeats: { type: 'infant' | 'toddler' | 'booster'; count: number }[];
  flight: FlightInfo | null;
  returnFlight: FlightInfo | null;
  nameSign: string | null;
  notes: string | null;
  /** Company invoice only: PO number, cost centre, guest name. */
  companyRef?: string | null;
  acceptTerms: true;
  /** Guests must send it; signed-in customers book with their profile. */
  contact?: BookingContact;
};

/** What a quote call ended with; the screen decides where to show errors. */
export type QuoteResult =
  | { ok: true; quote: Quote }
  | {
      ok: false;
      /** 'replaced' = a newer request is on its way: ignore this one. */
      code: string | null;
      message: string;
      /** validation_failed: the fields the API named. */
      fields: string[];
    };

type CreateBookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; errorCode: string | null; message: string };

type BookingStoreState = {
  airports: Airport[];
  isLoadingAirports: boolean;
  airportsError: string | null;
  savedAddresses: SavedAddress[];
  quote: Quote | null;
  /** The request the current `quote` answers (JSON), to see if it is stale. */
  quoteKey: string | null;
  isQuoting: boolean;
  quoteError: string | null;
  /** The trip itself was refused, so asking again will not help. */
  isTripRefused: boolean;
  isBooking: boolean;
  fetchAirports: () => Promise<void>;
  fetchPlaces: () => Promise<void>;
  requestQuote: (request: QuoteRequest) => Promise<QuoteResult>;
  clearQuote: () => void;
  createBooking: (
    request: CreateBookingRequest,
  ) => Promise<CreateBookingResult>;
};

let latestQuoteRequest = 0;

const toPlacePayload = ({ address, lat, lng, country }: Place): Place => ({
  address,
  lat,
  lng,
  ...(country ? { country } : {}),
});

/** The same key for the same trip and extras: a quote answers exactly one. */
export const quoteKeyOf = (request: QuoteRequest) => JSON.stringify(request);

/** No answer at all (no network, timed out): the same request may be sent again. */
const isNoAnswer = (err: unknown) =>
  err instanceof ApiError && (err.status === 0 || err.status === 408);

const errorFields = (err: unknown): string[] => {
  if (!(err instanceof ApiError)) {
    return [];
  }
  const details = (
    err.data as { error?: { details?: unknown } } | null | undefined
  )?.error?.details;
  if (details && typeof details === 'object' && !Array.isArray(details)) {
    const record = details as Record<string, unknown>;
    if (Array.isArray(record.fields)) {
      return record.fields.filter(
        (field): field is string => typeof field === 'string',
      );
    }
    return Object.keys(record);
  }
  return [];
};

/** "Some fields are not valid" does not help; name the fields. */
const bookingErrorMessage = (err: unknown): string => {
  if (!(err instanceof Error)) {
    return 'Could not book this trip.';
  }
  if (err instanceof ApiError && err.code === 'validation_failed') {
    const details = (
      err.data as { error?: { details?: Record<string, unknown> } } | null
    )?.error?.details;
    const fields = Object.keys(details ?? {}).map(key =>
      key.replace('contact.', ''),
    );
    if (fields.length > 0) {
      return `Please check: ${fields.join(', ')}.`;
    }
  }
  return err.message;
};

export const useBookingStore = create<BookingStoreState>((set, get) => ({
  airports: [],
  isLoadingAirports: false,
  airportsError: null,
  savedAddresses: [],
  quote: null,
  quoteKey: null,
  isQuoting: false,
  quoteError: null,
  isTripRefused: false,
  isBooking: false,

  fetchAirports: async () => {
    if (get().isLoadingAirports || get().airports.length > 0) {
      return;
    }
    set({ isLoadingAirports: true, airportsError: null });
    try {
      const response = await apiClient.get<{ data: Airport[] }>(
        ENDPOINTS.PUBLIC.AIRPORTS,
        { token: null },
      );
      set({ airports: response.data, isLoadingAirports: false });
    } catch (err: unknown) {
      set({
        isLoadingAirports: false,
        airportsError:
          err instanceof Error ? err.message : 'Could not load airports.',
      });
    }
  },

  fetchPlaces: async () => {
    const loadAddresses = async () => {
      if (!useAuthStore.getState().isAuthenticated) {
        set({ savedAddresses: [] });
        return;
      }
      const response = await apiClient.get<{ data: SavedAddress[] }>(
        ENDPOINTS.ME.ADDRESSES,
      );
      set({ savedAddresses: response.data });
    };
    await Promise.all([
      get().fetchAirports(),
      // Only a shortcut in the address list, so a failure is not shown.
      loadAddresses().catch(() => {}),
    ]);
  },

  requestQuote: async request => {
    const requestId = ++latestQuoteRequest;
    set({ isQuoting: true, quoteError: null, isTripRefused: false });
    try {
      const quote = await apiClient.post<Quote>(
        ENDPOINTS.PUBLIC.QUOTES,
        {
          ...request,
          pickup: toPlacePayload(request.pickup),
          ...(request.dropoff
            ? { dropoff: toPlacePayload(request.dropoff) }
            : {}),
          ...(request.stops
            ? { stops: request.stops.map(toPlacePayload) }
            : {}),
        },
        { token: null },
      );
      const withMedia: Quote = {
        ...quote,
        options: (quote.options ?? []).map(option => ({
          ...option,
          vehicle: withMediaUrls(option.vehicle),
        })),
      };
      if (requestId !== latestQuoteRequest) {
        // A newer request replaced this one.
        return { ok: false, code: 'replaced', message: '', fields: [] };
      }
      set({
        isQuoting: false,
        quote: withMedia,
        quoteKey: quoteKeyOf(request),
      });
      return { ok: true, quote: withMedia };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Could not get prices.';
      if (requestId !== latestQuoteRequest) {
        return { ok: false, code: 'replaced', message: '', fields: [] };
      }
      // The last good quote stays: the screen compares quoteKey to see it is
      // not for the trip on screen any more.
      set({
        isQuoting: false,
        quoteError: message,
        isTripRefused: err instanceof ApiError && err.status === 400,
      });
      return {
        ok: false,
        code: err instanceof ApiError ? err.code ?? null : null,
        message,
        fields: errorFields(err),
      };
    }
  },

  clearQuote: () => {
    latestQuoteRequest += 1;
    set({ quote: null, quoteKey: null, isQuoting: false, quoteError: null });
  },

  createBooking: async request => {
    set({ isBooking: true });
    const send = async (): Promise<Booking> => {
      if (useAuthStore.getState().isAuthenticated) {
        const response = await apiClient.post<{ data: Booking }>(
          ENDPOINTS.BOOKINGS,
          request,
        );
        useTripsStore.getState().resetLists();
        return response.data;
      }
      const response = await apiClient.post<{
        data: Booking;
        guestToken: string;
      }>(ENDPOINTS.PUBLIC.BOOKINGS, request, { token: null });
      useTripsStore
        .getState()
        .addGuestTrip(response.data.id, response.guestToken);
      return response.data;
    };
    try {
      try {
        return { ok: true, booking: await send() };
      } catch (err: unknown) {
        if (!isNoAnswer(err)) {
          throw err;
        }
        // Slow network: the same quoteId never books twice, so the very
        // same request is safe to send once more.
        return { ok: true, booking: await send() };
      }
    } catch (err: unknown) {
      return {
        ok: false,
        errorCode: err instanceof ApiError ? err.code ?? null : null,
        message: bookingErrorMessage(err),
      };
    } finally {
      set({ isBooking: false });
    }
  },
}));
