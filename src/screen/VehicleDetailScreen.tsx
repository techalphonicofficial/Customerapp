import React, { useState } from 'react';
import {
  Image,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CATEGORY_LABELS,
  useVehiclesStore,
  Vehicle,
  VehicleMedia,
} from '../store';
import { Pop } from './motion';
import {
  BackIcon,
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  MAX_CONTENT_WIDTH,
} from './ui';

type VehicleDetailScreenProps = {
  vehicle: Vehicle;
  actionLabel: string;
  onAction: () => void;
  onBack: () => void;
};

const FALLBACK_PHOTO = require('../assest/images/homecar.jpg');

const VehicleDetailScreen = ({
  vehicle,
  actionLabel,
  onAction,
  onBack,
}: VehicleDetailScreenProps) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<string[]>([]);

  // Quotes do not carry the gallery; the fleet list does.
  const fleetVehicle = useVehiclesStore(state =>
    state.vehicles.find(item => item.id === vehicle.id),
  );
  const gallery: VehicleMedia[] = vehicle.media ?? fleetVehicle?.media ?? [];
  const media: VehicleMedia[] =
    gallery.length > 0
      ? gallery
      : [
          {
            kind: 'image',
            url: vehicle.photoUrl ?? '',
            thumbUrl: null,
            altText: vehicle.name,
          },
        ];

  const coverOf = (item: VehicleMedia) => {
    const uri =
      item.kind === 'video' ? item.thumbUrl ?? vehicle.photoUrl : item.url;
    return uri && !brokenUrls.includes(uri) ? uri : null;
  };

  const specs = [
    { label: 'Passengers', value: vehicle.passengers },
    { label: 'Suitcases', value: vehicle.suitcases },
    { label: 'Carry-ons', value: vehicle.carryOns },
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.gallery, { paddingTop: insets.top + 60 }]}>
          <Pop active>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={event =>
                setPage(Math.round(event.nativeEvent.contentOffset.x / width))
              }
            >
              {media.map(item => {
                const uri = coverOf(item);
                return (
                  <View key={item.url} style={[styles.slide, { width }]}>
                    <Image
                      source={uri ? { uri } : FALLBACK_PHOTO}
                      style={styles.photo}
                      resizeMode="cover"
                      onError={() =>
                        uri && setBrokenUrls(current => [...current, uri])
                      }
                      accessibilityLabel={item.altText ?? vehicle.name}
                    />
                    {item.kind === 'video' ? (
                      <TouchableOpacity
                        style={styles.playButton}
                        onPress={() =>
                          Linking.openURL(item.url).catch(() => {})
                        }
                        activeOpacity={0.85}
                        accessibilityRole="button"
                        accessibilityLabel="Play video"
                      >
                        <View style={styles.playTriangle} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          </Pop>
          {media.length > 1 ? (
            <View style={styles.dots}>
              {media.map((item, index) => (
                <View
                  key={item.url}
                  style={[styles.dot, index === page && styles.dotActive]}
                />
              ))}
            </View>
          ) : null}
        </View>

        <EnterView style={styles.body} fromY={20} delay={180}>
          <Text style={styles.category}>
            {CATEGORY_LABELS[vehicle.category]?.toUpperCase()}
          </Text>
          <Text style={styles.name}>{vehicle.name}</Text>
          {vehicle.description ? (
            <Text style={styles.description}>{vehicle.description}</Text>
          ) : null}
          <View style={styles.specs}>
            {specs.map(spec => (
              <View key={spec.label} style={styles.spec}>
                <Text style={styles.specValue}>{spec.value}</Text>
                <Text style={styles.specLabel}>{spec.label}</Text>
              </View>
            ))}
          </View>
        </EnterView>
      </ScrollView>

      <TouchableOpacity
        style={[styles.back, { top: insets.top + 10 }]}
        onPress={onBack}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <BackIcon />
      </TouchableOpacity>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 16) + 4 },
        ]}
      >
        <CenteredColumn>
          <Button fullWidth label={actionLabel} onPress={onAction} />
        </CenteredColumn>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  gallery: { backgroundColor: '#FFFFFF', paddingBottom: 18 },
  slide: { aspectRatio: 1.5, justifyContent: 'center', alignItems: 'center' },
  photo: { width: '100%', height: '100%' },
  playButton: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(17, 19, 24, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playTriangle: {
    marginLeft: 5,
    borderTopWidth: 12,
    borderBottomWidth: 12,
    borderLeftWidth: 19,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: COLORS.brand,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#D5D9E2' },
  dotActive: { width: 20, backgroundColor: COLORS.ink },
  // Wide screens: a centred 480 column (+ the side padding).
  body: {
    paddingHorizontal: 18,
    paddingTop: 24,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  category: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.brandDark,
    marginBottom: 4,
  },
  name: { fontSize: 27, fontWeight: '700', color: COLORS.ink },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.muted,
    marginTop: 10,
  },
  specs: { flexDirection: 'row', gap: 10, marginTop: 22 },
  spec: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 18,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  specValue: { fontSize: 24, fontWeight: '700', color: COLORS.ink },
  specLabel: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  back: {
    position: 'absolute',
    left: 18,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingTop: 14,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
});

export default VehicleDetailScreen;
