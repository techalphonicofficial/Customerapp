/**
 * Follow the chauffeur's car on the map (see /docs/customer, section 11h).
 *
 * Positions come straight from Firebase Realtime Database; our API only gives
 * a short-lived Firebase sign-in token (POST …/bookings/{id}/live, guests with
 * X-Booking-Token). This Firebase sign-in is only for the map: it is not the
 * app login, and it is signed out as soon as the map closes.
 *
 * The customer's own location is never used.
 */
import { getApp } from '@react-native-firebase/app';
import {
  getAuth,
  signInWithCustomToken,
  signOut,
} from '@react-native-firebase/auth';
import { getDatabase, onValue, ref } from '@react-native-firebase/database';
import { ApiError } from '../api';
import type { LiveAccess, LivePosition } from '../store';
import { useTripsStore } from '../store';

/** on = following · off = office has live tracking off (hide the map) · not_live = trip ended. */
export type FollowState = 'loading' | 'on' | 'off' | 'not_live';

/** Ask for a new token this long before the old one runs out. */
const RENEW_BEFORE_MS = 5 * 60000;
/** Network trouble: try again after this. */
const RETRY_MS = 30000;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const toPosition = (value: unknown): LivePosition | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const v = value as Record<string, unknown>;
  if (!isNumber(v.lat) || !isNumber(v.lng)) {
    return null;
  }
  return {
    lat: v.lat,
    lng: v.lng,
    heading: isNumber(v.heading) ? v.heading : undefined,
    speed: isNumber(v.speed) ? v.speed : undefined,
    at: isNumber(v.at) ? v.at : Date.now(),
  };
};

/** Only one map follows a car at a time: the last one wins. */
let activeStop: (() => void) | null = null;

/**
 * Starts following the car of a booking. Returns stop(), which stops listening
 * and signs out of Firebase Auth.
 */
export const followCar = (
  bookingId: string,
  onPosition: (position: LivePosition) => void,
  onState: (state: FollowState) => void,
): (() => void) => {
  activeStop?.();

  let stopped = false;
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  let listenedAt = 0;
  const listen = (access: LiveAccess) => {
    listenedAt = Date.now();
    unsubscribe?.();
    const db = getDatabase(getApp(), access.databaseUrl);
    unsubscribe = onValue(
      ref(db, access.path),
      snapshot => {
        const position = toPosition(snapshot.val());
        if (position && !stopped) {
          onPosition(position);
        }
      },
      () => {
        // Permission denied: the token ran out or the trip ended. Renew now.
        // Refused again right away: wait, or this would never stop asking.
        if (!stopped) {
          schedule(Date.now() - listenedAt < RETRY_MS ? RETRY_MS : 0);
        }
      },
    );
  };

  const schedule = (inMs: number) => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(connect, inMs);
  };

  const connect = async () => {
    timer = null;
    let access: LiveAccess;
    try {
      access = await useTripsStore.getState().requestLive(bookingId);
    } catch (err) {
      if (stopped) {
        return;
      }
      if (err instanceof ApiError && err.code === 'live_tracking_off') {
        onState('off');
        return;
      }
      if (err instanceof ApiError && err.code === 'not_live') {
        onState('not_live');
        return;
      }
      schedule(RETRY_MS);
      return;
    }
    if (stopped) {
      return;
    }
    try {
      await signInWithCustomToken(getAuth(getApp()), access.token);
    } catch {
      if (!stopped) {
        schedule(RETRY_MS);
      }
      return;
    }
    if (stopped) {
      return;
    }
    listen(access);
    onState('on');
    const renewIn = Math.max(
      new Date(access.expiresAt).getTime() - Date.now() - RENEW_BEFORE_MS,
      RETRY_MS,
    );
    schedule(renewIn);
  };

  const stop = () => {
    if (stopped) {
      return;
    }
    stopped = true;
    if (timer) {
      clearTimeout(timer);
    }
    unsubscribe?.();
    unsubscribe = null;
    if (activeStop === stop) {
      activeStop = null;
    }
    const auth = getAuth(getApp());
    if (auth.currentUser) {
      signOut(auth).catch(() => {});
    }
  };

  activeStop = stop;
  onState('loading');
  connect();
  return stop;
};
