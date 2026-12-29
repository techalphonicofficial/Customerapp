/**
 * The road of a trip from our API, with distance and driving time from the car
 * to where it is heading. Asked about once a minute, and sooner when the car
 * leaves the road we drew. Without an answer the map works, only without a line.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { decodePath, measureRoad, placeOnRoad, Point } from './geo';

export type TripRoute = {
  path: string | null;
  live: {
    to: 'pickup' | 'dropoff';
    path: string;
    km: number;
    minutes: number;
  } | null;
};

const REFRESH_MS = 60000;
const OFF_ROAD_MS = 15000;
const OFF_ROAD_M = 120;

export const useTripRoute = (
  load: (car: Point | null) => Promise<TripRoute>,
  /** A new trip or status: the old answer is not true any more. */
  key: string,
  car: Point | null,
) => {
  const [answer, setAnswer] = useState<{ key: string; route: TripRoute }>();
  const askedAt = useRef(0);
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
        (offRoad && age >= OFF_ROAD_MS);
      if (!due || asking.current) {
        return;
      }
      asking.current = true;
      askedAt.current = Date.now();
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
  }, [key, offRoad]);

  // Google's answer is from up to a minute ago: count down what was driven since.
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

  return { ride, toTarget, live };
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
