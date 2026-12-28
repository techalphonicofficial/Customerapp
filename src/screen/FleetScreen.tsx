import React, { useEffect, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CATEGORY_LABELS,
  useAppConfigStore,
  useVehiclesStore,
  Vehicle,
  VehicleCategory,
} from '../store';
import { Chip, COLORS, EnterView, ErrorCard, PageHeader } from './ui';
import VehicleCard, { VehicleCardSkeleton } from './VehicleCard';

type FleetScreenProps = {
  onBack: () => void;
  onOpenVehicle: (vehicle: Vehicle) => void;
};

const FleetScreen = ({ onBack, onOpenVehicle }: FleetScreenProps) => {
  const insets = useSafeAreaInsets();
  const businessName = useAppConfigStore(state => state.config.businessName);
  const vehicles = useVehiclesStore(state => state.vehicles);
  const isLoading = useVehiclesStore(state => state.isLoading);
  const error = useVehiclesStore(state => state.error);
  const fetchVehicles = useVehiclesStore(state => state.fetchVehicles);
  const [category, setCategory] = useState<VehicleCategory | null>(null);

  useEffect(() => {
    fetchVehicles();
  }, [fetchVehicles]);

  const categories = (Object.keys(CATEGORY_LABELS) as VehicleCategory[]).filter(
    key => vehicles.some(vehicle => vehicle.category === key),
  );
  const shown = category
    ? vehicles.filter(vehicle => vehicle.category === category)
    : vehicles;
  const isFirstLoad = isLoading && vehicles.length === 0;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader title="Our Fleet" eyebrow={businessName} onBack={onBack} />
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label="All"
            selected={category === null}
            onPress={() => setCategory(null)}
          />
          {categories.map(key => (
            <Chip
              key={key}
              label={CATEGORY_LABELS[key]}
              selected={category === key}
              onPress={() => setCategory(key)}
            />
          ))}
        </ScrollView>
      </View>
      <FlatList
        // A new key per category replays the entrance animation.
        key={category ?? 'all'}
        data={shown}
        keyExtractor={vehicle => vehicle.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isLoading && !isFirstLoad}
            onRefresh={fetchVehicles}
          />
        }
        renderItem={({ item, index }) => (
          <EnterView fromY={24} delay={Math.min(index, 4) * 70}>
            <VehicleCard
              showFacilities
              vehicle={item}
              onPress={() => onOpenVehicle(item)}
            />
          </EnterView>
        )}
        ListHeaderComponent={
          error ? (
            <ErrorCard message={error} onAction={fetchVehicles} />
          ) : undefined
        }
        ListEmptyComponent={
          isFirstLoad ? (
            <View style={styles.skeletons}>
              <VehicleCardSkeleton />
              <VehicleCardSkeleton />
              <VehicleCardSkeleton />
            </View>
          ) : error ? undefined : (
            <Text style={styles.empty}>No vehicles to show right now.</Text>
          )
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  chips: { paddingHorizontal: 18, paddingVertical: 14, gap: 8 },
  list: { paddingHorizontal: 18, gap: 16 },
  skeletons: { gap: 16 },
  empty: {
    textAlign: 'center',
    marginTop: 48,
    fontSize: 14.5,
    color: COLORS.muted,
  },
});

export default FleetScreen;
