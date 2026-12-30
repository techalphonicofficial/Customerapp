/**
 * The light, quiet trip map of both apps (same file in both): what happens now
 * on top (time, distance), under it one road, the places that matter now and
 * the car, which drives on the road and points along it. While it drives, the
 * car stays in the middle; a finger moves the map, "Re-center" goes back. The
 * corner button opens the same map on the full screen, with what matters now.
 */
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import {
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { placeOnRoad, Point, Road, roadBetween, turnAngle } from '../live/geo';
import MovingCar, { CarPosition, FRAME_MS, Pose, RoadLine } from './CarMarker';
import { COLORS } from './ui';

export type MapPin = {
  key: string;
  label: string;
  kind: 'pickup' | 'stop' | 'dropoff';
  place: Point & { address?: string };
};

export type MapInfo = {
  title: string;
  text?: string;
  /** Small label on the right. */
  badge?: { text: string; tone: 'good' | 'warn' };
};

export type MapTurn = {
  /** Google's word, e.g. TURN_LEFT. */
  type: string;
  /** "200 m" */
  distance: string;
  text: string;
};

const PIN_COLOR = {
  pickup: '#15803D',
  stop: '#B45309',
  dropoff: '#DC2626',
};

/** Google's map without shops, bus stops and road numbers, in soft colours. */
const LIGHT_MAP = [
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#7A818C' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ visibility: 'on' }, { color: '#E1F1E2' }],
  },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'administrative.land_parcel',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry.fill',
    stylers: [{ color: '#FFFFFF' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#E3E6EA' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.fill',
    stylers: [{ color: '#FCEFCB' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#F0DFAE' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#CFE6F7' }],
  },
];

/** Close enough to read the streets around the car. */
const CAR_ZOOM =
  Platform.OS === 'android' ? { zoom: 16.5 } : { altitude: 1400 };
/** Coming to the car takes this long; after that the map moves with it. */
const COME_MS = 600;
const TOUCH_MS = 4000;
/** While the whole road is shown, it is fitted again this often. */
const FOLLOW_MS = 15000;
/** Room around what is shown. Android counts in real pixels here. */
const SCALE = Platform.OS === 'android' ? PixelRatio.get() : 1;
const EDGE = {
  top: Math.round(64 * SCALE),
  right: Math.round(48 * SCALE),
  bottom: Math.round(40 * SCALE),
  left: Math.round(48 * SCALE),
};

const toLatLng = (point: Point) => ({
  latitude: point.lat,
  longitude: point.lng,
});

const hasPosition = (place: Point) =>
  Number.isFinite(place.lat) &&
  Number.isFinite(place.lng) &&
  !(place.lat === 0 && place.lng === 0);

const regionOf = (points: Point[]) => {
  const lats = points.map(point => point.lat);
  const lngs = points.map(point => point.lng);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max((north - south) * 1.7, 0.012),
    longitudeDelta: Math.max((east - west) * 1.7, 0.012),
  };
};

/** Android turns a marker into a picture: keep drawing until it is ready. */
const useDrawn = () => {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  return drawn;
};

const PlacePin = ({ pin }: { pin: MapPin }) => {
  const drawn = useDrawn();
  const color = PIN_COLOR[pin.kind];
  return (
    <Marker
      coordinate={toLatLng(pin.place)}
      // The middle of the dot is the place.
      anchor={{ x: 0.5, y: 41 / 49 }}
      tracksViewChanges={!drawn}
      zIndex={5}
      title={pin.label}
      description={pin.place.address}
    >
      <View style={styles.pin} collapsable={false}>
        <View style={[styles.tag, { backgroundColor: color }]}>
          <Text style={styles.tagText} allowFontScaling={false}>
            {pin.label}
          </Text>
        </View>
        <View style={[styles.stem, { backgroundColor: color }]} />
        <View style={[styles.dot, { borderColor: color }]} />
      </View>
    </Marker>
  );
};

type Props = {
  /** Changes with the trip and its status: the map then shows everything again. */
  step: string;
  /** Only the places that matter now. */
  pins: MapPin[];
  road: Road;
  car: CarPosition | null;
  /** The road is the one the car drives now: it stays on it, no line behind it. */
  drivesRoad: boolean;
  info: MapInfo | null;
  carTitle?: string;
  /** The map turns with the car: ahead is up (Android). */
  headingUp?: boolean;
  turn?: MapTurn | null;
  /** km/h; undefined = not shown. */
  speed?: number;
  footer?: ReactNode;
  /** Full screen only: who and where; call `close` before leaving the map. */
  renderFullInfo?: (close: () => void) => ReactNode;
};

const MapCard = ({
  step,
  pins: allPins,
  road,
  car,
  drivesRoad,
  info,
  carTitle,
  headingUp = false,
  turn,
  speed,
  footer,
  renderFullInfo,
  isFull,
  onToggleFull,
}: Props & { isFull: boolean; onToggleFull: () => void }) => {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  /** A finger moved the map. */
  const [isFree, setIsFree] = useState(false);
  const fittedAt = useRef(0);
  const pins = allPins.filter(pin => hasPosition(pin.place));
  const pinsKey = pins
    .map(pin => `${pin.place.lat},${pin.place.lng}`)
    .join('|');
  const hasRoad = road.points.length > 1;
  const hasCar = car !== null;
  // Without a car (not driving yet) the whole ride is shown.
  const shows = isFree ? 'free' : hasCar ? 'car' : 'all';
  const follows = ready && shows === 'car';

  // A new step starts at the car again, even after a finger moved the map.
  useEffect(() => {
    setIsFree(false);
  }, [step]);
  useEffect(() => {
    fittedAt.current = 0;
  }, [step, pinsKey, hasRoad, hasCar, shows, ready]);

  const showAll = useRef(() => {});
  showAll.current = () => {
    // Only what is still ahead: the map comes closer while the car does.
    const from = car && drivesRoad ? placeOnRoad(road, car)?.along ?? 0 : 0;
    const points = [
      ...pins.map(pin => pin.place),
      ...(car ? [car] : []),
      ...roadBetween(road, from, road.metres),
    ];
    if (points.length === 1) {
      mapRef.current?.animateToRegion(regionOf(points), 500);
    } else if (points.length > 1) {
      mapRef.current?.fitToCoordinates(points.map(toLatLng), {
        edgePadding: EDGE,
        animated: true,
      });
    }
  };
  useEffect(() => {
    if (
      !ready ||
      shows !== 'all' ||
      Date.now() - fittedAt.current < FOLLOW_MS
    ) {
      return;
    }
    fittedAt.current = Date.now();
    showAll.current();
  }, [ready, shows, step, pinsKey, hasRoad, car]);

  // The car stays in the middle: the map makes every step the car makes.
  const pose = useRef<Pose | null>(null);
  const waitUntil = useRef(0);
  /** 0 = no finger on the map. */
  const touchedAt = useRef(0);
  const centre = useRef((_ms: number, _zoom?: boolean) => {});
  centre.current = (ms, zoom = false) => {
    const at = pose.current ?? car;
    if (!at) {
      return;
    }
    mapRef.current?.animateCamera(
      {
        center: toLatLng(at),
        // Apple Maps does not turn the car with the map: north stays up there.
        heading: headingUp && Platform.OS === 'android' ? at.heading ?? 0 : 0,
        pitch: 0,
        // Only when coming to the car: fingers may choose another zoom.
        ...(zoom ? CAR_ZOOM : {}),
      },
      { duration: ms },
    );
  };
  useEffect(() => {
    if (!follows) {
      return;
    }
    waitUntil.current = Date.now() + COME_MS;
    centre.current(COME_MS, true);
    // The car may have stopped while the map was coming.
    const timer = setTimeout(() => centre.current(200), COME_MS + 50);
    return () => clearTimeout(timer);
  }, [follows, step]);
  const handleMove = (next: Pose) => {
    pose.current = next;
    // The end of a touch can get lost: after a while the car wins again.
    const isTouched = Date.now() - touchedAt.current < TOUCH_MS;
    if (follows && !isTouched && Date.now() >= waitUntil.current) {
      centre.current(FRAME_MS);
    }
  };
  const handleTouchEnd = () => {
    touchedAt.current = 0;
  };
  const handleRecenter = () => {
    touchedAt.current = 0;
    setIsFree(false);
  };

  if (pins.length === 0) {
    return null;
  }
  return (
    <View
      style={isFull ? [styles.full, { paddingTop: insets.top }] : styles.card}
    >
      {info ? (
        <View style={styles.info} accessibilityLiveRegion="polite">
          <View style={styles.flex}>
            <Text style={styles.title}>{info.title}</Text>
            {info.text ? <Text style={styles.text}>{info.text}</Text> : null}
          </View>
          {info.badge ? (
            <View
              style={[
                styles.badge,
                info.badge.tone === 'warn' && styles.badgeWarn,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  info.badge.tone === 'warn' && styles.badgeTextWarn,
                ]}
              >
                {info.badge.text}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {turn ? (
        <View style={styles.turn} accessible accessibilityLiveRegion="polite">
          <Text
            style={[
              styles.turnArrow,
              { transform: [{ rotate: `${turnAngle(turn.type)}deg` }] },
            ]}
            allowFontScaling={false}
          >
            ↑
          </Text>
          <View style={styles.flex}>
            <Text style={styles.turnDistance}>{turn.distance}</Text>
            <Text style={styles.turnText} numberOfLines={2}>
              {turn.text}
            </Text>
          </View>
        </View>
      ) : null}
      <View
        style={isFull ? styles.mapFull : styles.mapSpace}
        onTouchStart={() => {
          touchedAt.current = Date.now();
        }}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          // Always light: without this the map follows the phone's dark mode.
          userInterfaceStyle="light"
          customMapStyle={LIGHT_MAP}
          initialRegion={regionOf(pins.map(pin => pin.place))}
          maxZoomLevel={18}
          onMapReady={() => setReady(true)}
          onPanDrag={() => setIsFree(true)}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsIndoors={false}
          showsBuildings={false}
          showsPointsOfInterests={false}
          zoomControlEnabled={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
        >
          {hasRoad && !(car && drivesRoad) ? (
            <RoadLine points={roadBetween(road, 0, road.metres)} />
          ) : null}
          {pins.map(pin => (
            <PlacePin key={`${pin.key}:${pin.label}`} pin={pin} />
          ))}
          {car ? (
            <MovingCar
              position={car}
              road={drivesRoad && hasRoad ? road : null}
              title={carTitle}
              onMove={handleMove}
            />
          ) : null}
        </MapView>
        {speed !== undefined ? (
          <View
            style={styles.speed}
            accessible
            accessibilityLabel={`Speed ${speed} kilometres per hour`}
          >
            <Text style={styles.speedNumber} allowFontScaling={false}>
              {speed}
            </Text>
            <Text style={styles.speedUnit} allowFontScaling={false}>
              km/h
            </Text>
          </View>
        ) : null}
        <Pressable
          style={({ pressed }) => [
            styles.expand,
            pressed && styles.controlPressed,
          ]}
          onPress={onToggleFull}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={isFull ? 'Close full screen' : 'Full screen map'}
        >
          {isFull ? (
            <>
              <View style={[styles.closeBar, styles.closeBarA]} />
              <View style={[styles.closeBar, styles.closeBarB]} />
            </>
          ) : (
            <View style={styles.corners}>
              <View style={[styles.corner, styles.cornerTopLeft]} />
              <View style={[styles.corner, styles.cornerTopRight]} />
              <View style={[styles.corner, styles.cornerBottomLeft]} />
              <View style={[styles.corner, styles.cornerBottomRight]} />
            </View>
          )}
        </Pressable>
        <View style={styles.controls} pointerEvents="box-none">
          {isFree ? (
            <Pressable
              style={({ pressed }) => [
                styles.control,
                styles.recenter,
                pressed && styles.recenterPressed,
              ]}
              onPress={handleRecenter}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Re-center the map"
            >
              <View style={styles.target}>
                <View style={styles.targetDot} />
              </View>
              <Text style={[styles.controlText, styles.recenterText]}>
                Re-center
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {isFull ? (
        <View style={{ paddingBottom: insets.bottom }}>
          {renderFullInfo?.(onToggleFull)}
          {footer}
        </View>
      ) : (
        footer
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  full: { flex: 1, backgroundColor: COLORS.card },
  mapFull: { flex: 1, backgroundColor: '#F5F6F7' },
  expand: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3E6EA',
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  corners: { width: 18, height: 18 },
  corner: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderColor: COLORS.ink,
  },
  cornerTopLeft: { top: 0, left: 0, borderTopWidth: 2.5, borderLeftWidth: 2.5 },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
  },
  closeBar: {
    position: 'absolute',
    width: 20,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.ink,
  },
  closeBarA: { transform: [{ rotate: '45deg' }] },
  closeBarB: { transform: [{ rotate: '-45deg' }] },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.ink },
  text: { marginTop: 2, fontSize: 13.5, color: COLORS.muted },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#E7F6EC',
  },
  badgeWarn: { backgroundColor: '#FEF3E2' },
  badgeText: { fontSize: 12.5, fontWeight: '700', color: COLORS.success },
  badgeTextWarn: { color: '#B45309' },
  mapSpace: { height: 340, backgroundColor: '#F5F6F7' },
  // Heights add up to 49: the anchor above depends on it.
  pin: { height: 49, alignItems: 'center' },
  tag: {
    height: 26,
    paddingHorizontal: 11,
    borderRadius: 13,
    justifyContent: 'center',
  },
  tagText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  stem: { width: 2.5, height: 7 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 4.5,
    backgroundColor: '#FFFFFF',
  },
  turn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.brand,
  },
  turnArrow: {
    width: 40,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    textAlign: 'center',
    color: COLORS.goldLight,
  },
  turnDistance: { fontSize: 19, fontWeight: '800', color: COLORS.goldLight },
  turnText: { fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  // Above Google's logo, which has to stay visible.
  speed: {
    position: 'absolute',
    left: 12,
    bottom: 46,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3E6EA',
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  speedNumber: {
    fontSize: 20,
    lineHeight: 23,
    fontWeight: '800',
    color: COLORS.ink,
  },
  speedUnit: { fontSize: 10.5, fontWeight: '600', color: COLORS.muted },
  controls: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    alignItems: 'flex-end',
    gap: 8,
  },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3E6EA',
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  controlPressed: { backgroundColor: '#F1F3F5' },
  controlText: { fontSize: 13.5, fontWeight: '700', color: COLORS.ink },
  recenter: { backgroundColor: COLORS.brand, borderColor: COLORS.gold },
  recenterPressed: { backgroundColor: '#3A3A42' },
  recenterText: { color: '#FFFFFF' },
  target: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFFFFF',
  },
});

const TripMap = (props: Props) => {
  const [isFull, setIsFull] = useState(false);
  const toggle = () => setIsFull(value => !value);
  return (
    <>
      {/* One map at a time: the small one rests while the big one is open. */}
      {isFull ? (
        <View style={[styles.card, styles.mapSpace]} />
      ) : (
        <MapCard {...props} isFull={false} onToggleFull={toggle} />
      )}
      <Modal
        visible={isFull}
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={toggle}
      >
        {isFull ? <MapCard {...props} isFull onToggleFull={toggle} /> : null}
      </Modal>
    </>
  );
};

export default TripMap;
