/**
 * Makes pushes ring the phone.
 *
 * - Android channel `valiant_default` (importance high, sound, vibration):
 *   the API sends its pushes on it (see /docs/customer). Without the channel
 *   Android drops them into a quiet fallback channel.
 * - App open: Firebase shows nothing for a push, so we post the same
 *   notification ourselves on `valiant_alert` (sound + vibration, no extra
 *   pop-up on top of the in-app alert). It also stays in the tray.
 */
import notifee, {
  AndroidImportance,
  AndroidVisibility,
  EventType,
} from '@notifee/react-native';
import { Platform } from 'react-native';

/** The channel the API puts its pushes on. */
export const PUSH_CHANNEL_ID = 'valiant_default';
/** Our own copy of a push that came while the app was open. */
const ALERT_CHANNEL_ID = 'valiant_alert';

const VIBRATION = [300, 400, 300, 400];

/** Call once at startup (index.js), before any push can arrive. */
export const setupNotificationChannels = async () => {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    await notifee.createChannel({
      id: PUSH_CHANNEL_ID,
      name: 'Trips and updates',
      description: 'Your chauffeur, trip changes and reminders',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
      vibrationPattern: VIBRATION,
      lights: true,
      visibility: AndroidVisibility.PUBLIC,
    });
    await notifee.createChannel({
      id: ALERT_CHANNEL_ID,
      name: 'Alerts while the app is open',
      importance: AndroidImportance.DEFAULT,
      sound: 'default',
      vibration: true,
      vibrationPattern: VIBRATION,
      visibility: AndroidVisibility.PUBLIC,
    });
  } catch (err) {
    console.warn('[push] channels failed', err);
  }
};

/** Rings the phone for a push that arrived while the app is open. */
export const ringForPush = async (push: {
  id: string;
  title: string;
  body: string;
  data: Record<string, string>;
}) => {
  try {
    await notifee.displayNotification({
      id: push.id,
      title: push.title,
      body: push.body,
      data: push.data,
      android: {
        channelId: ALERT_CHANNEL_ID,
        smallIcon: 'ic_notification',
        color: '#C9A227',
        pressAction: { id: 'default' },
        autoCancel: true,
      },
      ios: {
        sound: 'default',
        foregroundPresentationOptions: {
          sound: true,
          badge: true,
          banner: false,
          list: true,
        },
      },
    });
  } catch (err) {
    console.warn('[push] could not ring', err);
  }
};

/** Takes our copy out of the tray once it was opened in the app. */
export const clearPushNotification = (id: string) => {
  notifee.cancelNotification(id).catch(() => {});
};

const dataOf = (value: Record<string, unknown> | undefined) => {
  const data: Record<string, string> = {};
  Object.entries(value ?? {}).forEach(([key, item]) => {
    if (typeof item === 'string') {
      data[key] = item;
    }
  });
  return data;
};

/** Must run once at startup (index.js): notifee needs a background handler. */
export const registerRingBackgroundHandler = () => {
  notifee.onBackgroundEvent(async () => {
    // A tap on our copy opens the app; startPush handles it from there.
  });
};

/**
 * Taps on our own copy in the tray (app open, or opened from it).
 * Returns cleanup.
 */
export const onRingPressed = (
  open: (push: { id: string; data: Record<string, string> }) => void,
): (() => void) => {
  notifee
    .getInitialNotification()
    .then(initial => {
      if (initial?.notification.id) {
        open({
          id: initial.notification.id,
          data: dataOf(initial.notification.data),
        });
      }
    })
    .catch(() => {});
  return notifee.onForegroundEvent(({ type, detail }) => {
    if (type === EventType.PRESS && detail.notification?.id) {
      open({
        id: detail.notification.id,
        data: dataOf(detail.notification.data),
      });
    }
  });
};
