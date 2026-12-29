/**
 * The light, quiet trip map of both apps (same file in both): what happens now
 * on top (time, distance), under it one road, the places that matter now and
 * the car, which drives on the road and points along it.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { placeOnRoad, Point, Road, roadBetween } from '../live/geo';
import MovingCar, { RoadLine } from './CarMarker';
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

const PIN_COLOR = {
  pickup: '#15803D',
  stop: '#B45309',
  dropoff: '#DC2626',
};

/** Google's map without shops, bus stops and road numbers, in soft colours. */
const LIGHT_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#F5F6F7' }] },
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

/** While the car drives, the map shows car and target again this often. */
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

const TripMap = ({
  step,
  pins: allPins,
  road,
  car,
  drivesRoad,
  info,
  carTitle,
}: {
  /** Changes with the trip and its status: the map then shows everything again. */
  step: string;
  /** Only the places that matter now. */
  pins: MapPin[];
  road: Road;
  car: (Point & { heading?: number; speed?: number }) | null;
  /** The road is the one the car drives now: it stays on it, no line behind it. */
  drivesRoad: boolean;
  info: MapInfo | null;
  carTitle?: string;
}) => {
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(false);
  const fittedAt = useRef(0);
  const pins = allPins.filter(pin => hasPosition(pin.place));
  const pinsKey = pins
    .map(pin => `${pin.place.lat},${pin.place.lng}`)
    .join('|');
  const hasRoad = road.points.length > 1;
  const hasCar = car !== null;

  // A new step shows everything again, even after a finger moved the map.
  useEffect(() => {
    setMoved(false);
  }, [step]);
  useEffect(() => {
    fittedAt.current = 0;
  }, [step, pinsKey, hasRoad, hasCar, moved, ready]);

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
    if (!ready || moved || Date.now() - fittedAt.current < FOLLOW_MS) {
      return;
    }
    fittedAt.current = Date.now();
    showAll.current();
  }, [ready, moved, step, pinsKey, hasRoad, car]);

  if (pins.length === 0) {
    return null;
  }
  return (
    <View style={styles.card}>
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
      <View style={styles.mapSpace}>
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
          onPanDrag={() => setMoved(true)}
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
            />
          ) : null}
        </MapView>
        {moved ? (
          <Pressable
            style={({ pressed }) => [
              styles.recenter,
              pressed && styles.recenterPressed,
            ]}
            onPress={() => setMoved(false)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Show the whole route again"
          >
            <View style={styles.target}>
              <View style={styles.targetDot} />
            </View>
          </Pressable>
        ) : null}
      </View>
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
  recenter: {
    position: 'absolute',
    right: 12,
    bottom: 12,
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
  recenterPressed: { backgroundColor: '#F1F3F5' },
  target: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2.5,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.ink,
  },
});

export default TripMap;
