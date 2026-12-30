import React, { memo, ReactNode, useState } from 'react';
import {
  Image,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { CATEGORY_LABELS, Vehicle } from '../store';
import { FacilityChips, VehiclePhotoStrip } from './carPhotos';
import { COLORS, PressScale, Skeleton } from './ui';

const FALLBACK_PHOTO = require('../assest/images/homecar.jpg');

type VehicleCardProps = {
  vehicle: Vehicle;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** All its photos and what it has inside (choosing a vehicle, Our fleet). */
  showFacilities?: boolean;
  /** Price, warnings and links below the specs. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

const VehicleCard = ({
  vehicle,
  onPress,
  selected = false,
  disabled = false,
  showFacilities = false,
  children,
  style,
}: VehicleCardProps) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const hasPhoto = vehicle.photoUrl !== null && !photoFailed;

  return (
    <PressScale
      style={[
        styles.card,
        selected && styles.cardSelected,
        disabled && styles.cardDisabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={vehicle.name}
    >
      <View style={styles.photoBox}>
        <Image
          source={hasPhoto ? { uri: vehicle.photoUrl! } : FALLBACK_PHOTO}
          style={styles.photo}
          resizeMode="cover"
          onError={() => setPhotoFailed(true)}
        />
        <View style={styles.category}>
          <Text style={styles.categoryText}>
            {CATEGORY_LABELS[vehicle.category]?.toUpperCase()}
          </Text>
        </View>
        {selected ? (
          <View style={styles.check}>
            <Text style={styles.checkText}>✓</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {vehicle.name}
        </Text>
        <Text style={styles.specs}>
          {vehicle.passengers} passengers · {vehicle.suitcases} bags ·{' '}
          {vehicle.carryOns} carry-ons
        </Text>
        {showFacilities ? (
          <FacilityChips items={vehicle.facilities} style={styles.facilities} />
        ) : null}
        {showFacilities ? <VehiclePhotoStrip vehicle={vehicle} /> : null}
        {children}
      </View>
    </PressScale>
  );
};

export const VehicleCardSkeleton = ({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) => (
  <View style={[styles.card, style]}>
    <Skeleton style={styles.skeletonPhoto} />
    <View style={styles.body}>
      <Skeleton style={styles.skeletonTitle} />
      <Skeleton style={styles.skeletonLine} />
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.line,
  },
  cardSelected: { borderColor: COLORS.brand },
  cardDisabled: { opacity: 0.5 },
  photoBox: { aspectRatio: 1.5 },
  photo: { width: '100%', height: '100%' },
  category: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.brandDark,
  },
  check: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  body: { padding: 16, paddingTop: 14 },
  name: { fontSize: 18, fontWeight: '700', color: COLORS.ink },
  specs: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  facilities: { marginTop: 10 },
  skeletonPhoto: { aspectRatio: 1.5, borderRadius: 0 },
  skeletonTitle: { height: 18, width: '60%' },
  skeletonLine: { height: 13, width: '80%', marginTop: 10 },
});

export default memo(VehicleCard);
