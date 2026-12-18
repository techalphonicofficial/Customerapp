/**
 * The bell: every push is also kept on the API, so nothing is lost when the
 * phone was off (see /docs/customer, 12b). Signed-in customers only.
 */
import { create } from 'zustand';
import { apiClient, ENDPOINTS } from '../api';
import { useAuthStore } from './useAuthStore';

export type AppNotification = {
  id: string;
  event: string;
  title: string;
  body: string;
  /** What to open when tapped: screen, bookingId, tripId … (strings). */
  data: Record<string, string>;
  read: boolean;
  createdAt: string;
};

type ListResponse = {
  data: AppNotification[];
  nextCursor: string | null;
  unread: number;
};

type NotificationsStoreState = {
  items: AppNotification[];
  nextCursor: string | null;
  /** Red dot / count on the bell. */
  unread: number;
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;
  /** First page, or the next one with `more`. */
  fetch: (more?: boolean) => Promise<void>;
  /** Only the count for the bell (a push arrived, the app came back). */
  fetchUnread: () => Promise<void>;
  /** No ids = mark all as read. */
  markRead: (ids?: string[]) => Promise<void>;
  reset: () => void;
};

const PAGE_SIZE = 20;

// Bumped by reset so answers for the last account are dropped.
let generation = 0;

export const useNotificationsStore = create<NotificationsStoreState>(
  (set, get) => ({
    items: [],
    nextCursor: null,
    unread: 0,
    isLoading: false,
    isLoaded: false,
    error: null,

    fetch: async (more = false) => {
      const current = get();
      if (
        !useAuthStore.getState().isAuthenticated ||
        current.isLoading ||
        (more && !current.nextCursor)
      ) {
        return;
      }
      const started = generation;
      set({ isLoading: true, error: null });
      try {
        const response = await apiClient.get<ListResponse>(
          ENDPOINTS.NOTIFICATIONS,
          {
            params: {
              limit: PAGE_SIZE,
              cursor: more ? current.nextCursor : undefined,
            },
          },
        );
        if (started !== generation) {
          return;
        }
        set(state => ({
          items: more ? [...state.items, ...response.data] : response.data,
          nextCursor: response.nextCursor,
          unread: response.unread,
          isLoading: false,
          isLoaded: true,
        }));
      } catch (err: unknown) {
        if (started !== generation) {
          return;
        }
        set({
          isLoading: false,
          isLoaded: true,
          error:
            err instanceof Error && err.message
              ? err.message
              : 'Could not load notifications.',
        });
      }
    },

    fetchUnread: async () => {
      if (!useAuthStore.getState().isAuthenticated) {
        return;
      }
      const started = generation;
      try {
        const response = await apiClient.get<ListResponse>(
          ENDPOINTS.NOTIFICATIONS,
          { params: { limit: 1, unread: 'true' } },
        );
        if (started === generation) {
          set({ unread: response.unread });
        }
      } catch {
        // The bell keeps its last count.
      }
    },

    markRead: async ids => {
      if (!useAuthStore.getState().isAuthenticated) {
        return;
      }
      // Shown as read at once; the API answer brings the real count.
      set(state => {
        const items = state.items.map(item =>
          !ids || ids.includes(item.id) ? { ...item, read: true } : item,
        );
        const newlyRead = state.items.filter(
          item => !item.read && (!ids || ids.includes(item.id)),
        ).length;
        return {
          items,
          unread: ids ? Math.max(0, state.unread - newlyRead) : 0,
        };
      });
      const started = generation;
      try {
        const response = await apiClient.post<{
          data?: { unread?: number };
          unread?: number;
        } | null>(ENDPOINTS.NOTIFICATIONS_READ, ids ? { ids } : {});
        const unread = response?.unread ?? response?.data?.unread;
        if (started === generation && typeof unread === 'number') {
          set({ unread });
        }
      } catch {
        // The next load shows the real state.
      }
    },

    reset: () => {
      generation += 1;
      set({
        items: [],
        nextCursor: null,
        unread: 0,
        isLoading: false,
        isLoaded: false,
        error: null,
      });
    },
  }),
);

// Never show one account's notifications to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useNotificationsStore.getState().reset();
  }
});
