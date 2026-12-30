/**
 * The chauffeur's car on a map while a trip is live (on_the_way, arrived,
 * on_board). Positions come from Firebase through src/live/followCar.ts.
 *
 * No location permission is asked and the customer's own position is never
 * shown: customers book for later, so only the car and the trip places matter.
 */
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { FollowState, followCar } from '../live/followCar';
import { measureRoad } from '../live/geo';
import {
  clockIn,
  distanceText,
  isOnTime,
  minutesText,
  useTripRoute,
} from '../live/useTripRoute';
import { useTripsStore } from '../store';
import type { LivePosition, Place, TripStatus } from '../store';
import TripMap, { MapInfo, MapPin } from './TripMap';

/** Older than this: show "Last updated N min ago" (the car stays on the map). */
const STALE_AFTER_MS = 2 * 60000;
const NO_ROAD = measureRoad([]);

type Props = {
  bookingId: string;
  status: TripStatus;
  pickup: Place;
  dropoff: Place | null;
  /** The booked time, to say "On time". */
  pickupAt: string;
  /** 400 not_live: the trip is no longer live, reload the booking. */
  onNotLive: () => void;
  /** Full screen: the chauffeur, the car, message and call. */
  renderFullInfo?: (close: () => void) => ReactNode;
};

/** "Last updated 3 min ago", refreshed every 15 s; null while fresh. */
const useStaleLabel = (at: number | null) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  if (at === null || now - at < STALE_AFTER_MS) {
    return null;
  }
  const minutes = Math.max(Math.round((now - at) / 60000), 2);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `Last updated ${hours} h ago`;
  }
  return `Last updated ${minutes} min ago`;
};

const LiveTripMap = ({
  bookingId,
  status,
  pickup,
  dropoff,
  pickupAt,
  onNotLive,
  renderFullInfo,
}: Props) => {
  const [state, setState] = useState<FollowState>('loading');
  const [position, setPosition] = useState<LivePosition | null>(null);
  const stale = useStaleLabel(position?.at ?? null);
  const onNotLiveRef = useRef(onNotLive);
  onNotLiveRef.current = onNotLive;

  // Start on mount, stop listening and sign out of Firebase on unmount.
  useEffect(() => {
    const stop = followCar(bookingId, setPosition, next => {
      setState(next);
      if (next === 'not_live') {
        onNotLiveRef.current();
      }
    });
    return stop;
  }, [bookingId]);

  const loadRoute = useTripsStore(store => store.loadRoute);
  const step = `${bookingId}:${status}`;
  const { ride, toTarget, live, stop } = useTripRoute(
    point => loadRoute(bookingId, point),
    step,
    position,
  );

  // 503 live_tracking_off: no map at all, the status text is enough.
  if (state === 'off' || state === 'not_live') {
    return null;
  }

  // Before pickup: car + pickup. During the ride: car + next stop or drop-off.
  const onBoard = status === 'on_board';
  const pin: MapPin =
    onBoard && stop
      ? {
          key: 'stop',
          label: `Stop ${stop.number}`,
          kind: 'stop',
          place: stop.place,
        }
      : onBoard && dropoff
      ? { key: 'dropoff', label: 'Drop-off', kind: 'dropoff', place: dropoff }
      : { key: 'pickup', label: 'Pickup', kind: 'pickup', place: pickup };

  const info = ((): MapInfo => {
    if (status === 'arrived') {
      return {
        title: 'Your chauffeur is here',
        text: 'Waiting at your pickup point',
      };
    }
    if (!position) {
      return {
        title: onBoard ? 'You are on your way' : 'Your chauffeur is on the way',
        text: 'Finding the car…',
      };
    }
    // An old position: no arrival time from it, that would be a guess.
    if (stale) {
      return {
        title: onBoard ? 'You are on your way' : 'Your chauffeur is on the way',
        text: stale,
        badge: { text: 'Weak signal', tone: 'warn' },
      };
    }
    if (live) {
      return {
        title: `Arriving in ${minutesText(live.minutes)}`,
        text: `${distanceText(live.km)} ${
          live.to === 'pickup'
            ? 'away'
            : stop
            ? `to stop ${stop.number}`
            : 'to go'
        } · by ${clockIn(live.minutes)}`,
        badge:
          live.to === 'pickup' && isOnTime(live.minutes, pickupAt)
            ? { text: 'On time', tone: 'good' }
            : undefined,
      };
    }
    return {
      title: onBoard ? 'You are on your way' : 'Your chauffeur is on the way',
      text: onBoard ? dropoff?.address : undefined,
    };
  })();

  return (
    <TripMap
      step={step}
      pins={[pin]}
      road={status === 'arrived' ? NO_ROAD : onBoard && !live ? ride : toTarget}
      car={position}
      drivesRoad={status !== 'arrived'}
      info={info}
      renderFullInfo={renderFullInfo}
    />
  );
};

export default LiveTripMap;
