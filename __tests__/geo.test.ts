import {
  bearingBetween,
  decodePath,
  headingOnRoad,
  measureRoad,
  metresBetween,
  placeOnRoad,
  pointOnRoad,
  roadBetween,
  turnBetween,
  nextTurn,
  turnAngle,
  turnsOnRoad,
} from '../src/live/geo';

test('decodes a Google polyline', () => {
  expect(decodePath('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
    { lat: 38.5, lng: -120.2 },
    { lat: 40.7, lng: -120.95 },
    { lat: 43.252, lng: -126.453 },
  ]);
});

test('distance and direction', () => {
  const noida = { lat: 28.6, lng: 77.36 };
  expect(metresBetween(noida, { lat: 28.61, lng: 77.36 })).toBeCloseTo(
    1112,
    -1,
  );
  expect(bearingBetween(noida, { lat: 28.6, lng: 77.37 })).toBeCloseTo(90, 0);
});

// East for about 9.8 km, then north for about 11.1 km.
const road = measureRoad([
  { lat: 28.6, lng: 77.3 },
  { lat: 28.6, lng: 77.4 },
  { lat: 28.7, lng: 77.4 },
]);

test('the road behind the car is cut off, also in the middle of a long straight', () => {
  const on = placeOnRoad(road, { lat: 28.6001, lng: 77.35 })!;
  expect(on.offBy).toBeLessThan(20);
  const ahead = roadBetween(road, on.along, road.metres);
  expect(ahead).toHaveLength(3);
  expect(ahead[0].lng).toBeCloseTo(77.35, 4);
  expect(ahead[2].lat).toBeCloseTo(28.7, 6);
  expect(placeOnRoad(road, { lat: 28.65, lng: 77.35 })!.offBy).toBeGreaterThan(
    1000,
  );
  expect(placeOnRoad(measureRoad([]), { lat: 1, lng: 1 })).toBeNull();
});

test('the car points along the road and turns smoothly in the corner', () => {
  const corner = road.at[1];
  const north = (heading: number) => Math.abs(turnBetween(0, heading));
  expect(headingOnRoad(road, 100)).toBeCloseTo(90, 0);
  expect(headingOnRoad(road, corner)).toBeGreaterThan(30);
  expect(headingOnRoad(road, corner)).toBeLessThan(60);
  expect(north(headingOnRoad(road, corner + 100))).toBeLessThan(1);
  // Also at both ends.
  expect(headingOnRoad(road, 0)).toBeCloseTo(90, 0);
  expect(north(headingOnRoad(road, road.metres))).toBeLessThan(1);
  expect(pointOnRoad(road, road.metres + 50).lat).toBeCloseTo(28.7, 6);
  expect(turnBetween(350, 10)).toBe(20);
  expect(turnBetween(10, 350)).toBe(-20);
});

test('on a road that comes back, the car stays on its own part', () => {
  const thereAndBack = measureRoad([
    { lat: 28.6, lng: 77.3 },
    { lat: 28.6, lng: 77.4 },
    { lat: 28.60003, lng: 77.3 },
  ]);
  const car = { lat: 28.6, lng: 77.35 };
  const back = thereAndBack.metres * 0.75;
  const placed = placeOnRoad(thereAndBack, car, back - 60)!;
  expect(Math.abs(placed.along - back)).toBeLessThan(20);
  expect(placeOnRoad(thereAndBack, car, 4000)!.along).toBeLessThan(5000);
});

test('turns: the next one ahead, in driving order', () => {
  // North about 1.1 km, then east.
  const corner = measureRoad([
    { lat: 43.6, lng: -79.4 },
    { lat: 43.61, lng: -79.4 },
    { lat: 43.61, lng: -79.39 },
  ]);
  const turns = turnsOnRoad(corner, [
    { lat: 43.61, lng: -79.4, type: 'TURN_RIGHT', text: 'Turn right' },
    { lat: 43.61, lng: -79.395, type: 'TURN_LEFT', text: 'Turn left' },
  ]);
  const first = nextTurn(turns, 0);
  expect(first?.type).toBe('TURN_RIGHT');
  expect(first?.metres).toBeCloseTo(1112, -1);
  expect(nextTurn(turns, 1130)?.type).toBe('TURN_LEFT');
  expect(nextTurn(turns, corner.metres)).toBeNull();
});

test('turns: the arrow points to the right side', () => {
  expect(turnAngle('TURN_LEFT')).toBe(-90);
  expect(turnAngle('TURN_SLIGHT_RIGHT')).toBe(45);
  expect(turnAngle('TURN_SHARP_LEFT')).toBe(-135);
  expect(turnAngle('UTURN_LEFT')).toBe(180);
  expect(turnAngle('MERGE')).toBe(0);
});
