import { create } from 'zustand';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import { useAuthStore } from './useAuthStore';
import type { SavedCard } from './bookingTypes';

type RemoveCardResult = { ok: true } | { ok: false; message: string };

type CardsStoreState = {
  cards: SavedCard[];
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;
  removingId: string | null;
  fetchCards: () => Promise<void>;
  removeCard: (cardId: string) => Promise<RemoveCardResult>;
};

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

/** Saved cards of the signed-in customer. Cards are added by the sheet. */
export const useCardsStore = create<CardsStoreState>((set, get) => ({
  cards: [],
  isLoading: false,
  isLoaded: false,
  error: null,
  removingId: null,

  fetchCards: async () => {
    if (get().isLoading) {
      return;
    }
    set({ isLoading: true, error: null });
    try {
      const response = await apiClient.get<{ data: SavedCard[] }>(
        ENDPOINTS.ME.CARDS,
      );
      set({ cards: response.data, isLoading: false, isLoaded: true });
    } catch (err: unknown) {
      set({
        isLoading: false,
        isLoaded: true,
        error: errorText(err, 'Could not load your cards.'),
      });
    }
  },

  removeCard: async cardId => {
    set({ removingId: cardId });
    try {
      await apiClient.delete(
        `${ENDPOINTS.ME.CARDS}/${encodeURIComponent(cardId)}`,
      );
      set(state => ({
        cards: state.cards.filter(card => card.id !== cardId),
      }));
      return { ok: true };
    } catch (err: unknown) {
      // card_in_use: the API message says why ("used for an upcoming trip").
      const message =
        err instanceof ApiError && err.code === 'card_in_use'
          ? err.message ||
            'This card is used for an upcoming trip. Remove it after the trip.'
          : errorText(err, 'Could not remove the card.');
      return { ok: false, message };
    } finally {
      set({ removingId: null });
      get().fetchCards();
    }
  },
}));

// Never show one account's cards to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useCardsStore.setState({
      cards: [],
      isLoaded: false,
      error: null,
    });
  }
});
