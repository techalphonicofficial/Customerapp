/**
 * The road of a trip from our API, with distance and driving time from the car
 * to where it is heading. Every answer is a paid Google call, so it is asked
 * again only when the car leaves the road, or now and then. Without an answer the map works, only without a line.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  decodePath,
  measureRoad,
  metresBetween,
  nextTurn,
  placeOnRoad,
  Point,
  Turn,
  turnsOnRoad,
} from './geo';

export type TripRoute = {
  path: string | null;
  stops?: (Point & { address: string })[];
  /** How many of the stops are finished. */
  stopsDone?: number;
  live: {
    /** stop = the next one: stops[stopsDone]. */
    to: 'pickup' | 'stop' | 'dropoff';
    path: string;
    km: number;
    minutes: number;
    turns?: Turn[];
  } | null;
};

const REFRESH_MS = 5 * 60000;
const OFF_ROAD_MS = 10000;
const OFF_ROAD_M = 70;
/** Standing beside the road (a parking lot): the answer would be the same. */
const MOVED_M = 40;
/** This close our API tells the customer, so it has to hear from us then. */
const NEAR_MINUTES = 2;
const NEAR_MS = 20000;

export const useTripRoute = (
  load: (car: Point | null) => Promise<TripRoute>,
  /** A new trip or status: the old answer is not true any more. */
  key: string,
  car: Point | null,
  /** Chauffeur: ask once more when the pickup is near. */
  tellsNear = false,
) => {
  const [answer, setAnswer] = useState<{ key: string; route: TripRoute }>();
  const askedAt = useRef(0);
  const askedFrom = useRef<Point | null>(null);
  const asking = useRef(false);
  const keyRef = useRef(key);
  const loadRef = useRef(load);
  loadRef.current = load;

  const route = answer?.key === key ? answer.route : null;
  /** The whole trip: pickup, stops, drop-off. */
  const ride = useMemo(
    () => measureRoad(route?.path ? decodePath(route.path) : []),
    [route?.path],
  );
  /** From the car (when we asked) to where it is heading. */
  const toTarget = useMemo(
    () => measureRoad(route?.live ? decodePath(route.live.path) : []),
    [route?.live],
  );
  const place = useMemo(
    () => (car ? placeOnRoad(toTarget, car) : null),
    [toTarget, car],
  );

  const turns = useMemo(
    () => turnsOnRoad(toTarget, route?.live?.turns ?? []),
    [toTarget, route?.live],
  );
  // Google's answer is from a while ago: count down what was driven since.
  const live = useMemo(() => {
    if (!route?.live) {
      return null;
    }
    const { to, km, minutes } = route.live;
    const left =
      place && toTarget.metres > 0 && place.offBy <= OFF_ROAD_M
        ? 1 - place.along / toTarget.metres
        : 1;
    return {
      to,
      km: km * left,
      minutes: Math.max(Math.round(minutes * left), 1),
    };
  }, [route?.live, place, toTarget]);
  /** Only while the car is on the road: a turn of another road is wrong. */
  const turn =
    place && place.offBy <= OFF_ROAD_M ? nextTurn(turns, place.along) : null;
  const isNear =
    tellsNear &&
    live?.to === 'pickup' &&
    live.minutes <= NEAR_MINUTES &&
    (route?.live?.minutes ?? 0) > NEAR_MINUTES;

  const hadCar = useRef(false);
  const carRef = useRef(car);
  carRef.current = car;
  const offRoad = (place?.offBy ?? 0) > OFF_ROAD_M;

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (keyRef.current !== key) {
      keyRef.current = key;
      askedAt.current = 0;
      hadCar.current = false;
      asking.current = false;
    }
    const ask = () => {
      const now = carRef.current;
      const age = Date.now() - askedAt.current;
      const due =
        askedAt.current === 0 ||
        (now !== null && !hadCar.current) ||
        (now !== null && age >= REFRESH_MS) ||
        (isNear && age >= NEAR_MS) ||
        (offRoad &&
          age >= OFF_ROAD_MS &&
          now !== null &&
          (askedFrom.current === null ||
            metresBetween(askedFrom.current, now) >= MOVED_M));
      if (!due || asking.current) {
        return;
      }
      asking.current = true;
      askedAt.current = Date.now();
      askedFrom.current = now;
      hadCar.current = now !== null;
      loadRef
        .current(now)
        .then(next => {
          if (mounted.current && keyRef.current === key) {
            setAnswer({ key, route: next });
          }
        })
        .catch(() => {
          // Keep the last line; asked again later.
        })
        .finally(() => {
          if (keyRef.current === key) {
            asking.current = false;
          }
        });
    };
    ask();
    const timer = setInterval(ask, 5000);
    return () => clearInterval(timer);
  }, [key, offRoad, isNear]);

  /** The stop it is heading to, with its number. */
  const stopIndex = route?.stopsDone ?? 0;
  const stop =
    route?.live?.to === 'stop' && route.stops?.[stopIndex]
      ? { number: stopIndex + 1, place: route.stops[stopIndex] }
      : null;

  return { ride, toTarget, live, turn, stop };
};

/** "8 min", "1 h 5 min" */
export const minutesText = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${minutes} min`;
};

/** "350 m", "3.2 km", "24 km" */
export const distanceText = (km: number) => {
  if (km < 0.95) {
    return `${Math.max(Math.round(km * 20) * 50, 50)} m`;
  }
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
};

/** The clock time so many minutes from now: "12:45 PM". */
export const clockIn = (minutes: number) => {
  const at = new Date(Date.now() + minutes * 60000);
  const hour = at.getHours();
  return `${hour % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')} ${
    hour < 12 ? 'AM' : 'PM'
  }`;
};

/** A few minutes after the booked time still counts as on time. */
const GRACE_MS = 3 * 60000;
export const isOnTime = (minutes: number, dueAt: string) =>
  Date.now() + minutes * 60000 <= new Date(dueAt).getTime() + GRACE_MS;
