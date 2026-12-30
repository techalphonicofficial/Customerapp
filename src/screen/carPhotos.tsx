/**
 * Pictures of who and what is coming (see /docs/customer, 11h): the full
 * screen viewer, the photo of the car and the facilities chips.
 * Car photo links stop working after one to two days: they are always taken
 * from the trip on screen and never saved.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  GestureResponderEvent,
  Image,
  Modal,
  PanResponder,
  PanResponderGestureState,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveMediaUrl } from '../api';
import { useVehiclesStore } from '../store';
import type { TripCar, TripCarPhoto, Vehicle } from '../store';
import { COLORS } from './ui';

// ---- Facilities ----

/** "WiFi", "Bottled water" … as the office wrote them; nothing when empty. */
export const FacilityChips = ({
  items,
  style,
}: {
  items?: string[] | null;
  style?: StyleProp<ViewStyle>;
}) =>
  items?.length ? (
    <View style={[styles.chips, style]}>
      {items.map((item, index) => (
        <View key={`${item}-${index}`} style={styles.chip}>
          <View style={styles.chipCheck} />
          <Text style={styles.chipText}>{item}</Text>
        </View>
      ))}
    </View>
  ) : null;

// ---- Full screen viewer ----

export type ViewerPhoto = {
  url: string;
  /** Shown while the big picture loads, and when it cannot load. */
  thumbUrl?: string | null;
  label?: string | null;
};

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
const DOUBLE_TAP_MS = 280;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const fingerDistance = (event: GestureResponderEvent) => {
  const [a, b] = event.nativeEvent.touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
};

const ViewerImage = ({ photo }: { photo: ViewerPhoto }) => {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  return (
    <>
      {photo.thumbUrl && state !== 'ready' ? (
        <Image
          source={{ uri: photo.thumbUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
        />
      ) : null}
      {state !== 'failed' ? (
        <Image
          source={{ uri: photo.url }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
          accessibilityLabel={photo.label ?? 'Photo'}
        />
      ) : null}
      {state === 'loading' ? (
        <ActivityIndicator color="#FFFFFF" style={StyleSheet.absoluteFill} />
      ) : null}
    </>
  );
};

const ViewerBody = ({
  photos,
  startIndex,
  onClose,
}: {
  photos: ViewerPhoto[];
  startIndex: number;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(startIndex);
  const strip = useRef(new Animated.Value(-startIndex * width)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  /** Where the zoomed picture is now (the animated values, readable). */
  const at = useRef({ scale: 1, x: 0, y: 0 });
  const gesture = useRef({
    pinched: false,
    distance: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    lastTap: 0,
  });

  // The phone was turned: keep the same picture in the middle.
  useEffect(() => {
    strip.setValue(-index * width);
    // Only for a new width; swipes move the strip themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  const place = (next: { scale: number; x: number; y: number }) => {
    const roomX = ((next.scale - 1) * width) / 2;
    const roomY = ((next.scale - 1) * height) / 2;
    at.current = {
      scale: next.scale,
      x: clamp(next.x, -roomX, roomX),
      y: clamp(next.y, -roomY, roomY),
    };
    scale.setValue(at.current.scale);
    pan.setValue({ x: at.current.x, y: at.current.y });
  };

  const goTo = (next: number) => {
    const target = clamp(next, 0, photos.length - 1);
    if (target !== index) {
      place({ scale: 1, x: 0, y: 0 });
      setIndex(target);
    }
    Animated.spring(strip, {
      toValue: -target * width,
      damping: 30,
      stiffness: 260,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  };

  const onGrant = () => {
    const g = gesture.current;
    g.pinched = false;
    g.distance = 0;
    g.startX = at.current.x;
    g.startY = at.current.y;
  };

  const onMove = (
    event: GestureResponderEvent,
    state: PanResponderGestureState,
  ) => {
    const g = gesture.current;
    if (event.nativeEvent.touches.length >= 2) {
      const distance = fingerDistance(event);
      if (!g.distance) {
        g.pinched = true;
        g.distance = distance;
        g.startScale = at.current.scale;
        strip.setValue(-index * width);
      }
      place({
        scale: clamp((g.startScale * distance) / g.distance, 1, MAX_ZOOM),
        x: at.current.x,
        y: at.current.y,
      });
      return;
    }
    if (g.pinched) {
      // One finger left after a pinch: a new pinch starts from here.
      g.distance = 0;
      return;
    }
    if (at.current.scale > 1) {
      place({
        scale: at.current.scale,
        x: g.startX + state.dx,
        y: g.startY + state.dy,
      });
    } else {
      strip.setValue(-index * width + state.dx);
    }
  };

  const onRelease = (
    _event: GestureResponderEvent,
    state: PanResponderGestureState,
  ) => {
    const g = gesture.current;
    if (g.pinched) {
      if (at.current.scale < 1.05) {
        place({ scale: 1, x: 0, y: 0 });
      }
      return;
    }
    if (Math.abs(state.dx) < 8 && Math.abs(state.dy) < 8) {
      const now = Date.now();
      if (now - g.lastTap < DOUBLE_TAP_MS) {
        g.lastTap = 0;
        place({
          scale: at.current.scale > 1 ? 1 : DOUBLE_TAP_ZOOM,
          x: 0,
          y: 0,
        });
      } else {
        g.lastTap = now;
      }
      return;
    }
    if (at.current.scale === 1) {
      const far = Math.abs(state.dx) > width * 0.22;
      const fast = Math.abs(state.vx) > 0.4;
      goTo(far || fast ? index + (state.dx < 0 ? 1 : -1) : index);
    }
  };

  // The responder is made once; it always calls the newest handlers.
  const handlers = useRef({ onGrant, onMove, onRelease });
  useEffect(() => {
    handlers.current = { onGrant, onMove, onRelease };
  });
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => handlers.current.onGrant(),
      onPanResponderMove: (event, state) =>
        handlers.current.onMove(event, state),
      onPanResponderRelease: (event, state) =>
        handlers.current.onRelease(event, state),
      onPanResponderTerminate: (event, state) =>
        handlers.current.onRelease(event, state),
    }),
  ).current;

  const label = photos[index]?.label;

  return (
    <View style={styles.viewer}>
      <View style={styles.stage} {...responder.panHandlers}>
        <Animated.View
          style={[
            styles.strip,
            {
              width: width * photos.length,
              transform: [{ translateX: strip }],
            },
          ]}
        >
          {photos.map((photo, i) => (
            <Animated.View
              key={photo.url}
              style={[
                { width, height },
                i === index && {
                  transform: [
                    { translateX: pan.x },
                    { translateY: pan.y },
                    { scale },
                  ],
                },
              ]}
            >
              <ViewerImage photo={photo} />
            </Animated.View>
          ))}
        </Animated.View>
      </View>

      <TouchableOpacity
        style={[styles.close, { top: insets.top + 12 }]}
        onPress={onClose}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Close"
      >
        <View style={[styles.closeBar, styles.closeBarA]} />
        <View style={[styles.closeBar, styles.closeBarB]} />
      </TouchableOpacity>

      {label || photos.length > 1 ? (
        <View
          style={[styles.caption, { bottom: Math.max(insets.bottom, 16) + 12 }]}
          pointerEvents="none"
        >
          <Text style={styles.captionText}>
            {[
              label,
              photos.length > 1 ? `${index + 1} / ${photos.length}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

/** Full screen: swipe, pinch or double tap to zoom, close button. */
export const PhotoViewer = ({
  photos,
  startIndex,
  onClose,
}: {
  photos: ViewerPhoto[];
  /** null = closed. */
  startIndex: number | null;
  onClose: () => void;
}) => (
  <Modal
    visible={startIndex !== null && photos.length > 0}
    transparent
    animationType="fade"
    statusBarTranslucent
    navigationBarTranslucent
    onRequestClose={onClose}
  >
    {startIndex !== null && photos.length > 0 ? (
      <ViewerBody
        photos={photos}
        startIndex={Math.min(startIndex, photos.length - 1)}
        onClose={onClose}
      />
    ) : null}
  </Modal>
);

// ---- The photo of the car ----

const PHOTO_LABELS: Record<string, string> = {
  exterior: 'Outside',
  interior: 'Inside',
};

/** true when the server says the link no longer works (404). */
const isGone = async (url: string) => {
  try {
    return (await fetch(url)).status === 404;
  } catch {
    return false;
  }
};

/** All pictures in a row of small ones; tap → that one, full screen. */
const PhotoStrip = ({
  photos,
  onOpen,
}: {
  photos: ViewerPhoto[];
  onOpen: (index: number) => void;
}) =>
  photos.length > 1 ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.thumbs}
    >
      {photos.map((photo, index) => (
        <TouchableOpacity
          key={photo.url}
          onPress={() => onOpen(index)}
          activeOpacity={0.8}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Photo ${index + 1} of ${photos.length}`}
        >
          <Image
            source={{ uri: photo.thumbUrl ?? photo.url }}
            style={styles.thumb}
            resizeMode="cover"
          />
        </TouchableOpacity>
      ))}
    </ScrollView>
  ) : null;

/** Every picture of a type of car. Quotes and bookings carry only one. */
const usePhotosOf = (vehicle: Vehicle): ViewerPhoto[] => {
  const known = useVehiclesStore(state =>
    state.vehicles.find(item => item.id === vehicle.id),
  );
  const pictures = (vehicle.media ?? known?.media ?? [])
    .filter(item => item.kind === 'image')
    .map(item => ({ url: item.url, thumbUrl: item.thumbUrl }));
  return pictures.length > 0
    ? pictures
    : vehicle.photoUrl
    ? [{ url: vehicle.photoUrl }]
    : [];
};

/** The row for a card that already shows the first picture. */
export const VehiclePhotoStrip = ({ vehicle }: { vehicle: Vehicle }) => {
  const photos = usePhotosOf(vehicle);
  const [openAt, setOpenAt] = useState<number | null>(null);
  return photos.length > 1 ? (
    <View style={styles.stripSpace}>
      <PhotoStrip photos={photos} onOpen={setOpenAt} />
      <PhotoViewer
        photos={photos}
        startIndex={openAt}
        onClose={() => setOpenAt(null)}
      />
    </View>
  ) : null;
};

/** The big picture and the row of all of them. */
export const VehiclePhotos = ({ vehicle }: { vehicle: Vehicle }) => {
  const photos = usePhotosOf(vehicle);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  if (!photos.length || failed) {
    return null;
  }
  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.photo}
        onPress={() => setOpenAt(0)}
        activeOpacity={0.85}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Photo of ${vehicle.name}`}
      >
        <Image
          source={{ uri: photos[0].url }}
          style={styles.photoImage}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      </TouchableOpacity>
      <PhotoStrip photos={photos} onOpen={setOpenAt} />
      <PhotoViewer
        photos={photos}
        startIndex={openAt}
        onClose={() => setOpenAt(null)}
      />
    </View>
  );
};

/** The car that comes: its picture (outside first) and the row of all. */
export const CarPhoto = ({
  car,
  onReload,
}: {
  car: TripCar;
  /** Load the trip again: it brings new links. */
  onReload: () => Promise<void> | void;
}) => {
  /** failed = grey placeholder · gone = 404 also after loading again. */
  const [broken, setBroken] = useState<Record<string, 'failed' | 'gone'>>({});
  const [openAt, setOpenAt] = useState<number | null>(null);
  const reloaded = useRef(false);

  const isSample = car.photosOf === 'sample';
  const photos = (
    car.photosOf && car.photosOf !== 'none' ? car.photos ?? [] : []
  )
    .map((photo: TripCarPhoto) => ({
      url: resolveMediaUrl(photo.url) ?? '',
      thumbUrl: resolveMediaUrl(photo.thumbUrl) ?? resolveMediaUrl(photo.url),
      label: isSample ? null : PHOTO_LABELS[photo.kind] ?? null,
    }))
    .filter(photo => photo.url && broken[photo.url] !== 'gone');

  if (!photos.length) {
    return null;
  }

  const first = photos.find(photo => !broken[photo.url]) ?? photos[0];
  const failed = broken[first.url] === 'failed';

  const handleError = async (photo: ViewerPhoto) => {
    setBroken(current => ({ ...current, [photo.url]: 'failed' }));
    if (!(await isGone(photo.url))) {
      return;
    }
    // Another car, or an old link: one reload, then the picture is hidden.
    if (!reloaded.current) {
      reloaded.current = true;
      await onReload();
    }
    setBroken(current => ({ ...current, [photo.url]: 'gone' }));
  };

  return (
    <View style={styles.row}>
      {isSample ? (
        <Text style={styles.sample}>
          Sample photos. Your car may look different.
        </Text>
      ) : null}
      <TouchableOpacity
        style={styles.photo}
        onPress={() => setOpenAt(photos.indexOf(first))}
        disabled={failed}
        activeOpacity={0.85}
        accessibilityRole="imagebutton"
        accessibilityLabel={isSample ? 'Sample photo' : 'Photo of the car'}
      >
        {failed ? null : (
          <Image
            source={{ uri: first.url }}
            style={styles.photoImage}
            resizeMode="cover"
            onError={() => handleError(first)}
          />
        )}
        {photos.length > 1 && !failed ? (
          <Text style={styles.photoCount}>1 / {photos.length}</Text>
        ) : null}
      </TouchableOpacity>
      <PhotoStrip photos={photos} onOpen={setOpenAt} />
      <PhotoViewer
        photos={photos}
        startIndex={openAt}
        onClose={() => setOpenAt(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '100%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.brandTint,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipCheck: {
    width: 5,
    height: 9,
    borderRightWidth: 1.8,
    borderBottomWidth: 1.8,
    borderColor: COLORS.brandDark,
    transform: [{ rotate: '45deg' }],
    marginTop: -2,
  },
  chipText: {
    flexShrink: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.text,
  },
  row: { gap: 8 },
  sample: { fontSize: 12.5, lineHeight: 17, color: COLORS.muted },
  photo: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    overflow: 'hidden',
    // Grey until the picture is there.
    backgroundColor: COLORS.line,
  },
  stripSpace: { marginTop: 12 },
  thumbs: { gap: 8 },
  thumb: {
    width: 84,
    height: 60,
    borderRadius: 10,
    backgroundColor: COLORS.line,
  },
  photoImage: { width: '100%', height: '100%' },
  photoCount: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    borderRadius: 7,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  viewer: { flex: 1, backgroundColor: '#000000' },
  stage: { flex: 1, overflow: 'hidden' },
  strip: { flex: 1, flexDirection: 'row' },
  close: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBar: {
    position: 'absolute',
    width: 20,
    height: 2.4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  closeBarA: { transform: [{ rotate: '45deg' }] },
  closeBarB: { transform: [{ rotate: '-45deg' }] },
  caption: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  captionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
});
