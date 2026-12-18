/**
 * Journey cards on the Home screen (see /docs/customer, section 9b).
 * GET /v1/public/journey-types: the office edits the cards, their pictures,
 * words, order and button in the admin panel. The last answer is kept only to
 * show something while offline.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { apiClient, ENDPOINTS, resolveMediaUrl } from '../api';
import { zustandMmkvStorage } from '../storage';
import type { TripType } from './bookingTypes';

export type JourneyFeature = {
  /** plane, clock, wallet… The app draws its own icon; unknown → check. */
  icon: string;
  title: string;
  text: string;
};

export type JourneyAction = 'booking' | 'enquiry';

export type JourneyType = {
  id: string;
  /** For analytics only: never decide what the card does from it. */
  code: string;
  title: string;
  cardImageUrl: string | null;
  cardThumbUrl: string | null;
  /** null → the card picture (and the app's own one when that is null). */
  heroImageUrl: string | null;
  headline: string | null;
  intro: string | null;
  features: JourneyFeature[];
  buttonLabel: string;
  /** booking: the booking steps; enquiry: the corporate enquiry form. */
  action: JourneyAction | string;
  /** For booking: the trip types offered, the first one chosen. */
  bookingTypes: TripType[];
  startAtAirport: boolean;
};

type JourneyTypesState = {
  items: JourneyType[];
  /** True once an answer came (now or in an earlier run). */
  hasLoaded: boolean;
  isLoading: boolean;
  error: string | null;
  fetchJourneyTypes: () => Promise<void>;
};

const TRIP_TYPES: TripType[] = ['one_way', 'round_trip', 'hourly'];

const toJourneyType = (raw: Partial<JourneyType>): JourneyType | null => {
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') {
    return null;
  }
  return {
    id: raw.id,
    code: raw.code ?? '',
    title: raw.title,
    cardImageUrl: resolveMediaUrl(raw.cardImageUrl),
    cardThumbUrl: resolveMediaUrl(raw.cardThumbUrl),
    heroImageUrl: resolveMediaUrl(raw.heroImageUrl),
    headline: raw.headline ?? null,
    intro: raw.intro ?? null,
    features: Array.isArray(raw.features)
      ? raw.features.filter(
          (f): f is JourneyFeature => Boolean(f) && typeof f.title === 'string',
        )
      : [],
    buttonLabel: raw.buttonLabel?.trim() || 'Continue',
    action: raw.action ?? 'booking',
    // Unknown trip types are dropped so the booking steps never break.
    bookingTypes: Array.isArray(raw.bookingTypes)
      ? raw.bookingTypes.filter(type => TRIP_TYPES.includes(type))
      : [],
    startAtAirport: raw.startAtAirport === true,
  };
};

export const useJourneyTypesStore = create<JourneyTypesState>()(
  persist(
    set => ({
      items: [],
      hasLoaded: false,
      isLoading: false,
      error: null,

      fetchJourneyTypes: async () => {
        set({ isLoading: true, error: null });
        try {
          const response = await apiClient.get<{
            data: Partial<JourneyType>[];
          }>(ENDPOINTS.PUBLIC.JOURNEY_TYPES, { token: null });
          const items = (Array.isArray(response?.data) ? response.data : [])
            .map(toJourneyType)
            .filter((item): item is JourneyType => item !== null);
          set({ items, hasLoaded: true, isLoading: false });
        } catch (err: unknown) {
          set({
            isLoading: false,
            error:
              err instanceof Error && err.message
                ? err.message
                : 'Could not load the journey types.',
          });
        }
      },
    }),
    {
      name: 'journey-types-storage',
      storage: createJSONStorage(() => zustandMmkvStorage),
      partialize: state => ({ items: state.items, hasLoaded: state.hasLoaded }),
    },
  ),
);
