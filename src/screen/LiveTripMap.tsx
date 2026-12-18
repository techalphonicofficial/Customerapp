/**
 * The chauffeur's car on a map while a trip is live (on_the_way, arrived,
 * on_board). Positions come from Firebase through src/live/followCar.ts.
 *
 * No location permission is asked and the customer's own position is never
 * shown: customers book for later, so only the car and the trip places matter.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { LatLng, Marker } from 'react-native-maps';
import { FollowState, followCar } from '../live/followCar';
import type { LivePosition, Place, TripStatus } from '../store';
import { Button, COLORS } from './ui';

/** Older than this: show "Last updated N min ago" (the car stays on the map). */
const STALE_AFTER_MS = 2 * 60000;
/** How long the car glides from one point to the next. */
const GLIDE_MS = 1200;
const FRAME_MS = 50;
const EDGE = { top: 70, right: 60, bottom: 60, left: 60 };

type Props = {
  bookingId: string;
  status: TripStatus;
  pickup: Place;
  dropoff: Place | null;
  /** 400 not_live: the trip is no longer live, reload the booking. */
  onNotLive: () => void;
};

const toLatLng = (place: { lat: number; lng: number }): LatLng => ({
  latitude: place.lat,
  longitude: place.lng,
});

/** Moves the car smoothly to each new point instead of jumping. */
const useGlide = (target: LivePosition | null) => {
  const [shown, setShown] = useState<LivePosition | null>(target);
  const shownRef = useRef<LivePosition | null>(target);

  useEffect(() => {
    if (!target) {
      return;
    }
    const from = shownRef.current;
    if (!from) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    const start = Date.now();
    // Turn the short way round (350° → 10° is +20°, not -340°).
    const fromHeading = from.heading ?? target.heading ?? 0;
    const toHeading = target.heading ?? fromHeading;
    const turn = ((toHeading - fromHeading + 540) % 360) - 180;
    const timer = setInterval(() => {
      const t = Math.min((Date.now() - start) / GLIDE_MS, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const next: LivePosition = {
        ...target,
        lat: from.lat + (target.lat - from.lat) * ease,
        lng: from.lng + (target.lng - from.lng) * ease,
        heading: (fromHeading + turn * ease + 360) % 360,
      };
      shownRef.current = next;
      setShown(next);
      if (t >= 1) {
        clearInterval(timer);
      }
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [target]);

  return shown;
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

const CarPin = ({ heading }: { heading: number }) => (
  <View style={styles.car}>
    <View
      style={[styles.carBody, { transform: [{ rotate: `${heading}deg` }] }]}
    >
      <View style={styles.carNose} />
    </View>
  </View>
);

const PlacePin = ({ label, dark }: { label: string; dark?: boolean }) => (
  <View style={styles.placePin}>
    <View style={[styles.placeTag, dark && styles.placeTagDark]}>
      <Text style={[styles.placeText, dark && styles.placeTextDark]}>
        {label}
      </Text>
    </View>
    <View style={[styles.placeDot, dark && styles.placeDotDark]} />
  </View>
);

const LiveTripMap = ({
  bookingId,
  status,
  pickup,
  dropoff,
  onNotLive,
}: Props) => {
  const mapRef = useRef<MapView>(null);
  const [state, setState] = useState<FollowState>('loading');
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [userMoved, setUserMoved] = useState(false);
  const car = useGlide(position);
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

  // Before pickup: car + pickup. During the ride: car + drop-off.
  const onBoard = status === 'on_board';
  const target = onBoard && dropoff ? dropoff : pickup;

  // A new phase shows both points again, even after the user moved the map.
  useEffect(() => {
    setUserMoved(false);
  }, [onBoard]);

  const hasCar = position !== null;
  useEffect(() => {
    if (userMoved || !position) {
      return;
    }
    mapRef.current?.fitToCoordinates([toLatLng(position), toLatLng(target)], {
      edgePadding: EDGE,
      animated: true,
    });
  }, [position, target, userMoved]);

  // 503 live_tracking_off: no map at all, the status text is enough.
  if (state === 'off' || state === 'not_live') {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: target.lat,
          longitude: target.lng,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onPanDrag={() => setUserMoved(true)}
      >
        <Marker
          coordinate={toLatLng(pickup)}
          anchor={{ x: 0.5, y: 1 }}
          tracksViewChanges={false}
        >
          <PlacePin label="Pickup" />
        </Marker>
        {onBoard && dropoff ? (
          <Marker
            coordinate={toLatLng(dropoff)}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
          >
            <PlacePin label="Drop-off" dark />
          </Marker>
        ) : null}
        {car ? (
          <Marker
            coordinate={toLatLng(car)}
            anchor={{ x: 0.5, y: 0.5 }}
            flat
            tracksViewChanges
          >
            <CarPin heading={car.heading ?? 0} />
          </Marker>
        ) : null}
      </MapView>

      {!hasCar ? (
        <View style={styles.banner} pointerEvents="none">
          <Text style={styles.bannerText}>Finding your chauffeur’s car…</Text>
        </View>
      ) : stale ? (
        <View style={styles.banner} pointerEvents="none">
          <Text style={styles.bannerText}>{stale}</Text>
        </View>
      ) : null}

      {userMoved && hasCar ? (
        <Button
          variant="secondary"
          size="sm"
          style={styles.recenter}
          label="Re-centre"
          onPress={() => setUserMoved(false)}
          accessibilityLabel="Show the car again"
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    height: 260,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.fill,
  },
  car: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carBody: {
    width: 26,
    height: 34,
    borderRadius: 9,
    backgroundColor: COLORS.brand,
    borderWidth: 3,
    borderColor: COLORS.gold,
    alignItems: 'center',
  },
  carNose: {
    marginTop: 3,
    width: 10,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.goldLight,
  },
  placePin: { alignItems: 'center' },
  placeTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
  },
  placeTagDark: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  placeText: { fontSize: 11, fontWeight: '700', color: COLORS.brandDark },
  placeTextDark: { color: COLORS.goldLight },
  placeDot: {
    marginTop: 3,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.gold,
    borderWidth: 2,
    borderColor: COLORS.card,
  },
  placeDotDark: { backgroundColor: COLORS.brand },
  banner: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(23,23,26,0.82)',
  },
  bannerText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  // Over the map: keeps a white card behind the outlined button.
  recenter: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: COLORS.card,
  },
});

export default LiveTripMap;
