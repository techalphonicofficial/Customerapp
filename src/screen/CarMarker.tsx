/**
 * The car on the trip map (same file in both apps): seen from above, driving
 * along the road line and pointing where the road goes. The line starts at the
 * car, so car, direction and line always move together.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';
import {
  headingOnRoad,
  metresBetween,
  placeOnRoad,
  Point,
  pointOnRoad,
  Road,
  roadBetween,
  turnBetween,
} from '../live/geo';

const CAR = require('../assest/images/mapcar.png');
/** The app's black with a gold edge: stands out on the light map. */
const LINE = '#1C1C21';
const EDGE = '#C9A46A';

/** The drive lasts as long as the time between two positions, within these. */
const MIN_GLIDE_MS = 800;
const MAX_GLIDE_MS = 6000;
export const FRAME_MS = 50;
/** Further than this is a new start (signal lost), not a drive: jump there. */
const JUMP_M = 1500;
/** GPS is this wrong at most: a car this close to the road is on it. */
const ON_ROAD_M = 35;
/** GPS makes a standing car go back a little: it stays where it is. */
const BACK_M = 30;
/** Faster than this (m/s) the phone's own direction can be trusted. */
const MOVING = 3;
const WRONG_WAY = 110;

export type CarPosition = Point & { heading?: number; speed?: number };
/** along = metres on the road; null = beside it, at its own position. */
export type Pose = Point & { heading: number; along: number | null };

export const RoadLine = ({ points }: { points: Point[] }) =>
  points.length > 1 ? (
    <>
      {[
        { color: EDGE, width: 10, zIndex: 1 },
        { color: LINE, width: 5, zIndex: 2 },
      ].map(({ color, width, zIndex }) => (
        <Polyline
          key={color}
          coordinates={points.map(point => ({
            latitude: point.lat,
            longitude: point.lng,
          }))}
          strokeColor={color}
          strokeWidth={width}
          lineCap="round"
          lineJoin="round"
          zIndex={zIndex}
        />
      ))}
    </>
  ) : null;

const poseOnRoad = (road: Road, along: number): Pose => ({
  ...pointOnRoad(road, along),
  heading: headingOnRoad(road, along),
  along,
});

/** Where the car belongs: on the road when it drives there, else as measured. */
export const poseFor = (
  car: CarPosition,
  road: Road | null,
  before: number | null,
): Pose => {
  const place = road ? placeOnRoad(road, car, before) : null;
  if (road && place && place.offBy <= ON_ROAD_M) {
    const back = before !== null ? before - place.along : 0;
    const along = back > 0 && back < BACK_M ? before! : place.along;
    const wrongWay =
      (car.speed ?? 0) > MOVING &&
      car.heading !== undefined &&
      Math.abs(turnBetween(car.heading, headingOnRoad(road, along))) >
        WRONG_WAY;
    if (!wrongWay) {
      return poseOnRoad(road, along);
    }
  }
  return { lat: car.lat, lng: car.lng, heading: car.heading ?? 0, along: null };
};

const useDrive = (
  car: CarPosition,
  road: Road | null,
  onMove?: (pose: Pose) => void,
) => {
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const [drive, setDrive] = useState(() => {
    const pose = poseFor(car, road, null);
    return { road, shown: pose, target: pose };
  });
  const shownRef = useRef(drive.shown);
  const roadRef = useRef(road);
  const carRef = useRef(car);
  const cameAt = useRef(Date.now());
  const endsAt = useRef(0);

  useEffect(() => {
    const start = Date.now();
    let from = shownRef.current;
    if (roadRef.current !== road) {
      // A new line for the same drive: find the car's place on it.
      const place = road ? placeOnRoad(road, from) : null;
      from = {
        ...from,
        along: place && place.offBy <= ON_ROAD_M ? place.along : null,
      };
      roadRef.current = road;
    }
    if (carRef.current !== car) {
      const gap = start - cameAt.current;
      cameAt.current = start;
      carRef.current = car;
      endsAt.current =
        start + Math.min(Math.max(gap, MIN_GLIDE_MS), MAX_GLIDE_MS);
    }
    const target = poseFor(car, road, from.along);
    const put = (shown: Pose) => {
      shownRef.current = shown;
      onMoveRef.current?.(shown);
      setDrive({ road, shown, target });
    };
    const metres = metresBetween(from, target);
    const turn = turnBetween(from.heading, target.heading);
    if (metres > JUMP_M || (metres < 0.5 && Math.abs(turn) < 1)) {
      put(target);
      return;
    }
    const duration = Math.max(endsAt.current - start, MIN_GLIDE_MS);
    const a = from.along;
    const b = target.along;
    const step = () => {
      const t = Math.min((Date.now() - start) / duration, 1);
      if (t >= 1) {
        put(target);
        return true;
      }
      // Coming from beside the road, or from another angle: turn quickly.
      const turned = Math.min(t * 3, 1);
      if (road && a !== null && b !== null && b >= a) {
        const pose = poseOnRoad(road, a + (b - a) * t);
        const rest = turnBetween(pose.heading, from.heading) * (1 - turned);
        put({ ...pose, heading: (pose.heading + rest + 360) % 360 });
      } else {
        put({
          lat: from.lat + (target.lat - from.lat) * t,
          lng: from.lng + (target.lng - from.lng) * t,
          heading: (from.heading + turn * turned + 360) % 360,
          along: null,
        });
      }
      return false;
    };
    step();
    const timer = setInterval(() => {
      if (step()) {
        clearInterval(timer);
      }
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [car, road]);

  return drive;
};

const MovingCar = ({
  position,
  road,
  title,
  onMove,
}: {
  position: CarPosition;
  /** The road it drives now; null = just show the car. */
  road: Road | null;
  title?: string;
  /** Every step of the drive, so the map can move with the car. */
  onMove?: (pose: Pose) => void;
}) => {
  const { road: line, shown, target } = useDrive(position, road, onMove);
  // Android draws the marker once: wait until the picture is there.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  // Two pieces: the long one changes only with a new position, the short one
  // between the moving car and there changes with every frame.
  const from =
    target.along ?? (line ? placeOnRoad(line, target)?.along ?? null : null);
  const far = useMemo(
    () => (line && from !== null ? roadBetween(line, from, line.metres) : []),
    [line, from],
  );
  const near =
    line && shown.along !== null && target.along !== null
      ? roadBetween(line, shown.along, target.along)
      : [];
  // Apple Maps cannot turn a marker, so the picture turns there.
  const turnsMarker = Platform.OS === 'android';
  return (
    <>
      <RoadLine points={far} />
      <RoadLine points={near} />
      <Marker
        coordinate={{ latitude: shown.lat, longitude: shown.lng }}
        anchor={{ x: 0.5, y: 0.5 }}
        flat
        rotation={turnsMarker ? shown.heading : 0}
        tracksViewChanges={turnsMarker ? !drawn : true}
        zIndex={10}
        title={title}
      >
        <Image
          source={CAR}
          fadeDuration={0}
          style={[
            styles.car,
            !turnsMarker && {
              transform: [{ rotate: `${shown.heading}deg` }],
            },
          ]}
        />
      </Marker>
    </>
  );
};

const styles = StyleSheet.create({ car: { width: 54, height: 54 } });

export default MovingCar;
