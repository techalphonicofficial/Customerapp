/**
 * Chat with the chauffeur, one per trip leg (see /docs/customer, 11i).
 * Messages live on our API: there is no live connection, the chat screen
 * asks for newer ones every 5 seconds and at once on a chat push.
 * Guests use the same calls under /v1/public/bookings with their token.
 */
import { create } from 'zustand';
import { apiClient, ApiError } from '../api';
import type { TripChatMessage, TripChatThread } from './bookingTypes';
import { useAuthStore } from './useAuthStore';
import { useTripsStore } from './useTripsStore';

/** A message being sent, or one that failed and can be sent again. */
export type PendingMessage = {
  /** Same id on every try: the server saves the message only once. */
  clientId: string;
  body: string;
  failed: boolean;
};

type ChatState = {
  thread: TripChatThread | null;
  pending: PendingMessage[];
  isLoading: boolean;
  error: string | null;
};

export type SendResult =
  | { ok: true }
  | { ok: false; code: string | null; message: string };

type TripChatStoreState = {
  /** Per trip leg (tripId). */
  chats: Record<string, ChatState>;
  /** The chat on screen now: its pushes only refresh it, no popup. */
  visibleTripId: string | null;
  setVisible: (tripId: string | null) => void;
  /** First load (newest 200), or only newer messages when there are some. */
  load: (bookingId: string, tripId: string, full?: boolean) => Promise<void>;
  send: (
    bookingId: string,
    tripId: string,
    body: string,
  ) => Promise<SendResult>;
  /** A failed message, sent again with the same clientId. */
  retry: (
    bookingId: string,
    tripId: string,
    clientId: string,
  ) => Promise<SendResult>;
  reset: () => void;
};

const EMPTY: ChatState = {
  thread: null,
  pending: [],
  isLoading: false,
  error: null,
};

/** A random uuid v4 for clientId (no native crypto needed). */
export const newClientId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    // The y digit is one of 8, 9, a, b.
    return (c === 'x' ? r : 8 + (r % 4)).toString(16);
  });

const lastSeq = (thread: TripChatThread | null) =>
  thread && thread.messages.length > 0
    ? thread.messages[thread.messages.length - 1].seq
    : null;

/** Adds messages once each, in seq order. */
const mergeMessages = (old: TripChatMessage[], fresh: TripChatMessage[]) => {
  const bySeq = new Map<number, TripChatMessage>();
  old.forEach(message => bySeq.set(message.seq, message));
  fresh.forEach(message => bySeq.set(message.seq, message));
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
};

const describe = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/** …/bookings/{id}/trips/{tripId}/chat, as customer or guest. */
const chatPath = (bookingId: string, tripId: string) => {
  const { path, options } = useTripsStore.getState().bookingPath(bookingId);
  return { path: `${path}/trips/${tripId}/chat`, options };
};

/** Loads in flight, so a 5 s tick does not start a second one. */
const loading = new Set<string>();
/** The newest seq already marked read, per trip. */
const readUpTo: Record<string, number> = {};

export const useTripChatStore = create<TripChatStoreState>((set, get) => {
  const patch = (tripId: string, next: Partial<ChatState>) =>
    set(state => ({
      chats: {
        ...state.chats,
        [tripId]: { ...(state.chats[tripId] ?? EMPTY), ...next },
      },
    }));

  const chatOf = (tripId: string) => get().chats[tripId] ?? EMPTY;

  /** Clears the unread badge and shows "Seen" to the chauffeur. */
  const markRead = (
    bookingId: string,
    tripId: string,
    thread: TripChatThread,
  ) => {
    const seq = lastSeq(thread);
    if (seq === null || (readUpTo[tripId] ?? -1) >= seq) {
      return;
    }
    readUpTo[tripId] = seq;
    const { path, options } = chatPath(bookingId, tripId);
    apiClient.post(`${path}/read`, { seq }, options).catch(() => {
      delete readUpTo[tripId];
    });
  };

  const sendOnce = async (
    bookingId: string,
    tripId: string,
    clientId: string,
    body: string,
  ): Promise<SendResult> => {
    try {
      const { path, options } = chatPath(bookingId, tripId);
      const response = await apiClient.post<{ data: TripChatMessage }>(
        path,
        { body, clientId },
        options,
      );
      const current = chatOf(tripId);
      patch(tripId, {
        pending: current.pending.filter(item => item.clientId !== clientId),
        thread: current.thread
          ? {
              ...current.thread,
              messages: mergeMessages(current.thread.messages, [response.data]),
            }
          : current.thread,
      });
      return { ok: true };
    } catch (err: unknown) {
      const code = err instanceof ApiError ? err.code ?? null : null;
      const current = chatOf(tripId);
      if (code === 'chat_closed') {
        // The trip ended: show it read only.
        patch(tripId, {
          pending: current.pending.filter(item => item.clientId !== clientId),
        });
        get().load(bookingId, tripId, true);
      } else {
        patch(tripId, {
          pending: current.pending.map(item =>
            item.clientId === clientId ? { ...item, failed: true } : item,
          ),
        });
      }
      return {
        ok: false,
        code,
        message: describe(err, 'Could not send the message.'),
      };
    }
  };

  return {
    chats: {},
    visibleTripId: null,

    setVisible: tripId => set({ visibleTripId: tripId }),

    load: async (bookingId, tripId, full = false) => {
      if (loading.has(tripId)) {
        return;
      }
      loading.add(tripId);
      const current = chatOf(tripId);
      const after = full ? null : lastSeq(current.thread);
      if (!current.thread || full) {
        patch(tripId, { isLoading: true });
      }
      try {
        const { path, options } = chatPath(bookingId, tripId);
        const response = await apiClient.get<{ data: TripChatThread }>(path, {
          ...options,
          params: after !== null ? { after } : undefined,
        });
        const fresh = response.data;
        const before = chatOf(tripId).thread;
        const thread: TripChatThread =
          before && after !== null
            ? {
                ...fresh,
                messages: mergeMessages(before.messages, fresh.messages),
              }
            : fresh;
        patch(tripId, { thread, isLoading: false, error: null });
        markRead(bookingId, tripId, thread);
      } catch (err: unknown) {
        patch(tripId, {
          isLoading: false,
          error: describe(err, 'Could not load the messages.'),
        });
      } finally {
        loading.delete(tripId);
      }
    },

    send: async (bookingId, tripId, text) => {
      const body = text.trim();
      if (!body) {
        return { ok: false, code: 'empty_message', message: '' };
      }
      const clientId = newClientId();
      patch(tripId, {
        pending: [...chatOf(tripId).pending, { clientId, body, failed: false }],
      });
      return sendOnce(bookingId, tripId, clientId, body);
    },

    retry: async (bookingId, tripId, clientId) => {
      const item = chatOf(tripId).pending.find(p => p.clientId === clientId);
      if (!item) {
        return { ok: true };
      }
      patch(tripId, {
        pending: chatOf(tripId).pending.map(p =>
          p.clientId === clientId ? { ...p, failed: false } : p,
        ),
      });
      return sendOnce(bookingId, tripId, clientId, item.body);
    },

    reset: () => {
      Object.keys(readUpTo).forEach(key => delete readUpTo[key]);
      set({ chats: {}, visibleTripId: null });
    },
  };
});

// Never show one account's chats to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useTripChatStore.getState().reset();
  }
});
