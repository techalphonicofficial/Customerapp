/** Small map maths. The chauffeur app has the same file: src/location/geo.ts. */
export type Point = { lat: number; lng: number };

const RAD = Math.PI / 180;
const EARTH_M = 6371000;

/** Straight-line metres between two points. */
export const metresBetween = (a: Point, b: Point) => {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(h));
};

/** Degrees from north to drive from one point to the next. */
export const bearingBetween = (a: Point, b: Point) => {
  const dLng = (b.lng - a.lng) * RAD;
  const y = Math.sin(dLng) * Math.cos(b.lat * RAD);
  const x =
    Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
    Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
};

/** Google's encoded polyline -> points. */
export const decodePath = (encoded: string): Point[] => {
  const points: Point[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result += (byte % 32) * 2 ** shift;
      shift += 5;
    } while (byte >= 32);
    return result % 2 === 1 ? -(result + 1) / 2 : result / 2;
  };
  while (index < encoded.length) {
    lat += next();
    lng += next();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
};

/** A road with, for each point, the metres driven from its start. */
export type Road = { points: Point[]; at: number[]; metres: number };

export const measureRoad = (points: Point[]): Road => {
  const at: number[] = [];
  let metres = 0;
  points.forEach((point, index) => {
    metres += index ? metresBetween(points[index - 1], point) : 0;
    at.push(metres);
  });
  return { points, at, metres };
};

/** Two parts of a road this close to the car are the same to its GPS. */
const SAME_M = 10;

/**
 * Where on the road the car is (metres from the start), and how far beside it.
 * `near` = where it was before: a road that passes the same place twice (or
 * its other direction) must not make the car jump.
 */
export const placeOnRoad = (
  road: Road,
  car: Point,
  near?: number | null,
): { along: number; offBy: number } | null => {
  const { points, at } = road;
  if (points.length < 2) {
    return null;
  }
  const squash = Math.cos(car.lat * RAD);
  const found: { along: number; offBy: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = (b.lng - a.lng) * squash;
    const dy = b.lat - a.lat;
    const length = dx * dx + dy * dy;
    const part =
      length === 0
        ? 0
        : ((car.lng - a.lng) * squash * dx + (car.lat - a.lat) * dy) / length;
    const t = Math.min(Math.max(part, 0), 1);
    found.push({
      along: at[i] + (at[i + 1] - at[i]) * t,
      offBy: metresBetween(
        { lat: a.lat + dy * t, lng: a.lng + (b.lng - a.lng) * t },
        car,
      ),
    });
  }
  const closest = found.reduce((x, y) => (y.offBy < x.offBy ? y : x));
  if (near === undefined || near === null) {
    return closest;
  }
  return found
    .filter(place => place.offBy <= closest.offBy + SAME_M)
    .reduce((x, y) =>
      Math.abs(y.along - near) < Math.abs(x.along - near) ? y : x,
    );
};

export const pointOnRoad = (road: Road, along: number): Point => {
  const metres = Math.min(Math.max(along, 0), road.metres);
  // The first road point after so many metres.
  let end = 1;
  let high = road.at.length - 1;
  while (end < high) {
    const middle = Math.floor((end + high) / 2);
    if (road.at[middle] > metres) {
      high = middle;
    } else {
      end = middle + 1;
    }
  }
  const a = road.points[end - 1];
  const b = road.points[end];
  const length = road.at[end] - road.at[end - 1];
  const t = length ? Math.min((metres - road.at[end - 1]) / length, 1) : 0;
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
};

/** Over this many metres a corner is turned smoothly instead of at once. */
const TURN_M = 14;

/** The direction of the road at a place: the way the car must point. */
export const headingOnRoad = (road: Road, along: number) => {
  const middle = Math.min(Math.max(along, 0), road.metres);
  return bearingBetween(
    pointOnRoad(road, middle - TURN_M / 2),
    pointOnRoad(road, middle + TURN_M / 2),
  );
};

/** The piece of road between two places on it. */
export const roadBetween = (road: Road, from: number, to: number): Point[] => {
  if (road.points.length < 2 || to <= from) {
    return [];
  }
  const middle = road.points.filter(
    (_, index) => road.at[index] > from && road.at[index] < to,
  );
  return [pointOnRoad(road, from), ...middle, pointOnRoad(road, to)];
};

/** Degrees to turn from one heading to another the short way (-180..180). */
export const turnBetween = (from: number, to: number) =>
  ((((to - from) % 360) + 540) % 360) - 180;

/** One place where the driver has to turn, from our API. */
export type Turn = Point & { type: string; text: string };
/** along = metres from the start of the road. */
export type RoadTurn = { along: number; type: string; text: string };

/** Puts the turns on the road, in driving order. */
export const turnsOnRoad = (road: Road, turns: Turn[]): RoadTurn[] => {
  let before = 0;
  return turns.flatMap(turn => {
    const place = placeOnRoad(road, turn, before);
    if (!place || place.along < before) {
      return [];
    }
    before = place.along;
    return [{ along: place.along, type: turn.type, text: turn.text }];
  });
};

/** A turn this close behind the car is still being driven. */
const TURNING_M = 8;

/** The next turn for a car at this place, and how far it is. */
export const nextTurn = (turns: RoadTurn[], along: number) => {
  const turn = turns.find(item => item.along > along - TURNING_M);
  return turn
    ? {
        type: turn.type,
        text: turn.text,
        metres: Math.max(turn.along - along, 0),
      }
    : null;
};

/** How far an "up" arrow turns to show it: -90 = left, 90 = right. */
export const turnAngle = (type: string) => {
  const side = type.endsWith('LEFT') ? -1 : type.endsWith('RIGHT') ? 1 : 0;
  if (type.startsWith('UTURN')) {
    return 180;
  }
  if (type.includes('SHARP')) {
    return side * 135;
  }
  if (/SLIGHT|RAMP|FORK/.test(type)) {
    return side * 45;
  }
  return side * 90;
};
