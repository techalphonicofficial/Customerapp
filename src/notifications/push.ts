/**
 * Firebase Cloud Messaging for the customer app (see /docs/customer,
 * sections 7 and "Notifications").
 *
 * - The token is saved on the API (PUT /v1/customer/me/push-token) while signed in.
 * - A push about a booking (data.bookingId) makes an open trip screen reload.
 * - Tapping a push with data.screen "booking" opens that trip screen;
 *   "chat" opens the chat of data.tripId; trip_completed opens the rating.
 * - A chat push only refreshes a chat that is already on screen.
 *
 * - Permission is asked after sign-in (not at app start), then the token is sent.
 * - A push while the app is open shows the in-app banner (PushBanner).
 *
 * Never parse title/body: use data.event, data.screen and the ids.
 */
import { getApp } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';
import { apiClient, ENDPOINTS } from '../api';
import {
  openNotificationTarget,
  useAuthStore,
  useNotificationsStore,
  usePushStore,
  useTripChatStore,
  useTripsStore,
} from '../store';
import { clearPushNotification, onRingPressed, ringForPush } from './ring';

const messaging = () => getMessaging(getApp());

type RemoteMessage = Parameters<Parameters<typeof onMessage>[1]>[0];

/** Must run once at startup, outside React (index.js). */
export const registerBackgroundHandler = () => {
  setBackgroundMessageHandler(messaging(), async () => {
    // Android shows the notification itself.
  });
};

const askPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'android') {
    if (Platform.Version < 33) {
      return true;
    }
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await requestPermission(messaging());
  return (
    status === AuthorizationStatus.AUTHORIZED ||
    status === AuthorizationStatus.PROVISIONAL
  );
};

/** Saves the token on the API; only signed-in customers have one there. */
const saveToken = async (token: string | null) => {
  if (!token || !useAuthStore.getState().isAuthenticated) {
    return;
  }
  try {
    await apiClient.put(ENDPOINTS.ME.PUSH_TOKEN, {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
  } catch (err) {
    console.warn('[push] could not save the token', err);
  }
};

type PushData = Record<string, string | object | undefined> | undefined;

const text = (data: PushData, key: string): string | null => {
  const value = data?.[key];
  return typeof value === 'string' && value ? value : null;
};

/** Any push about a booking: an open trip screen reloads. */
const noteBookingChange = (data: PushData) => {
  const bookingId = text(data, 'bookingId');
  if (bookingId) {
    usePushStore.getState().bookingChanged(bookingId);
    // New (e.g. booked by the office) or moved to another tab: reload My trips.
    useTripsStore.getState().resetLists();
  }
};

/** A tapped push: open its screen and mark it read. */
const openFromPush = (message: RemoteMessage | null) =>
  openFromData(message?.data);

/**
 * Opens what a push points to (data.screen and its ids) and marks it read:
 * a tapped push, our tray copy, or the in-app banner.
 */
export const openPushData = (data: PushData) => openFromData(data);

const openFromData = (data: PushData) => {
  if (!data) {
    return;
  }
  noteBookingChange(data);
  const target: Record<string, string> = {};
  Object.entries(data).forEach(([key, value]) => {
    if (typeof value === 'string') {
      target[key] = value;
    }
  });
  openNotificationTarget(target);
  const notificationId = text(data, 'notificationId');
  if (notificationId) {
    useNotificationsStore.getState().markRead([notificationId]);
  }
};

/**
 * Listens for pushes. Asks permission and saves the token only once the
 * customer is signed in (now, or when they sign in later). Returns cleanup.
 */
export const startPush = (): (() => void) => {
  let token: string | null = null;
  let registering = false;

  const registerToken = () => {
    if (registering || !useAuthStore.getState().isAuthenticated) {
      return;
    }
    registering = true;
    askPermission()
      .then(() => getToken(messaging()))
      .then(value => {
        token = value;
        return saveToken(value);
      })
      .catch(err => console.warn('[push] token failed', err))
      .finally(() => {
        registering = false;
      });
  };

  // Already signed in (saved session): ask now; otherwise after sign-in.
  registerToken();

  const offRefresh = onTokenRefresh(messaging(), value => {
    token = value;
    saveToken(value);
  });

  // Signing in later: ask permission, then save the token for this account.
  const offAuth = useAuthStore.subscribe((state, previous) => {
    if (state.isAuthenticated && !previous.isAuthenticated) {
      if (token) {
        saveToken(token);
      } else {
        registerToken();
      }
    }
  });

  // Android shows nothing for a push while the app is open, so show it here.
  const offMessage = onMessage(messaging(), message => {
    noteBookingChange(message.data);
    // A new message in a chat on screen: load it, nothing more to show.
    const chatBookingId = text(message.data, 'bookingId');
    const chatTripId = text(message.data, 'tripId');
    if (
      text(message.data, 'event') === 'customer.chat_message' &&
      chatBookingId &&
      chatTripId
    ) {
      const chat = useTripChatStore.getState();
      chat.load(chatBookingId, chatTripId);
      if (chat.visibleTripId === chatTripId) {
        return;
      }
    } else {
      // One more on the bell (chat messages are not in the list).
      useNotificationsStore.getState().fetchUnread();
    }
    const { title, body } = message.notification ?? {};
    if (title || body) {
      const data: Record<string, string> = {};
      Object.entries(message.data ?? {}).forEach(([key, value]) => {
        if (typeof value === 'string') {
          data[key] = value;
        }
      });
      const id = data.notificationId ?? message.messageId ?? String(Date.now());
      // Ring and vibrate like a push in the background does.
      ringForPush({
        id,
        title: title ?? 'Valiant Limo',
        body: body ?? '',
        data,
      });
      // In-app banner at the top; a tap opens it like a tapped push.
      usePushStore.getState().showBanner({
        id,
        title: title ?? 'Valiant Limo',
        body: body ?? '',
        data,
      });
    }
  });

  // Tapped our copy in the tray: open it like a tapped push.
  const offRingPress = onRingPressed(({ id, data }) => {
    clearPushNotification(id);
    openFromData(data);
  });

  // Tapped while the app was in the background, or opened the app from closed.
  const offOpened = onNotificationOpenedApp(messaging(), openFromPush);
  getInitialNotification(messaging())
    .then(openFromPush)
    .catch(() => {});

  return () => {
    offRefresh();
    offAuth();
    offMessage();
    offOpened();
    offRingPress();
  };
};
