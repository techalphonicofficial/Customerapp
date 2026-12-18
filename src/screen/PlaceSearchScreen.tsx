import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Airport, Place, useAppConfigStore, useBookingStore } from '../store';
import {
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  Skeleton,
} from './ui';

/** `isAirport` unlocks flight number and Meet & Greet on the review step. */
export type PickedPlace = Place & { isAirport?: boolean };

type PlaceOption = {
  id: string;
  title: string;
  subtitle: string;
  place: PickedPlace;
  /** Airport code, shown instead of the pin. */
  code?: string;
};

export const airportToPlace = (airport: Airport): PickedPlace => ({
  address: airport.name,
  lat: airport.lat,
  lng: airport.lng,
  country: airport.country,
  isAirport: true,
});

// The API needs coordinates for every address and has no address search, so
// until Google Places is connected customers choose from these lists.
const POPULAR: [string, string, number, number][] = [
  ['Union Station', '65 Front St W, Toronto, ON', 43.6453, -79.3806],
  ['Fairmont Royal York', '100 Front St W, Toronto, ON', 43.646, -79.3817],
  ['Brookfield Place', '181 Bay St, Toronto, ON', 43.6468, -79.379],
  ['CN Tower', '290 Bremner Blvd, Toronto, ON', 43.6426, -79.3871],
  [
    'Four Seasons Hotel Toronto',
    '60 Yorkville Ave, Toronto, ON',
    43.6719,
    -79.3896,
  ],
  [
    'Yorkdale Shopping Centre',
    '3401 Dufferin St, Toronto, ON',
    43.7255,
    -79.4523,
  ],
  [
    'Square One Shopping Centre',
    '100 City Centre Dr, Mississauga, ON',
    43.5931,
    -79.6424,
  ],
  ['Niagara Falls', 'Niagara Pkwy, Niagara Falls, ON', 43.0896, -79.0849],
  [
    'Niagara-on-the-Lake',
    'Queen St, Niagara-on-the-Lake, ON',
    43.2553,
    -79.0717,
  ],
];

const POPULAR_OPTIONS: PlaceOption[] = POPULAR.map(
  ([title, subtitle, lat, lng]) => ({
    id: title,
    title,
    subtitle,
    place: { address: `${title}, ${subtitle}`, lat, lng, country: 'CA' },
  }),
);

type PlaceSearchScreenProps = {
  title: string;
  initialQuery?: string;
  onSelect: (place: PickedPlace) => void;
  onBack: () => void;
};

const PlaceSearchScreen = ({
  title,
  initialQuery = '',
  onSelect,
  onBack,
}: PlaceSearchScreenProps) => {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState(initialQuery);
  const airports = useBookingStore(state => state.airports);
  const isLoadingAirports = useBookingStore(state => state.isLoadingAirports);
  const airportsError = useBookingStore(state => state.airportsError);
  const fetchAirports = useBookingStore(state => state.fetchAirports);
  const savedAddresses = useBookingStore(state => state.savedAddresses);
  const supportPhone = useAppConfigStore(state => state.config.supportPhone);

  const sections: { title: string; options: PlaceOption[] }[] = [
    {
      title: 'SAVED ADDRESSES',
      options: savedAddresses.map(item => ({
        id: item.id,
        title: item.label,
        subtitle: item.address,
        place: item,
      })),
    },
    {
      title: 'AIRPORTS',
      options: airports.map(airport => ({
        id: airport.code,
        title: airport.name,
        code: airport.code,
        subtitle: `${airport.code} · ${
          airport.country === 'US' ? 'United States' : 'Canada'
        }`,
        place: airportToPlace(airport),
      })),
    },
    { title: 'POPULAR PLACES', options: POPULAR_OPTIONS },
  ];

  const needle = query.trim().toLowerCase();
  const visibleSections = sections
    .map(section => ({
      ...section,
      options: section.options.filter(option =>
        `${option.title} ${option.subtitle}`.toLowerCase().includes(needle),
      ),
    }))
    .filter(section => section.options.length > 0);

  return (
    <View style={styles.root}>
      <PageHeader title={title} onBack={onBack} />
      <View style={styles.searchBox}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Search airport, hotel or landmark"
          placeholderTextColor={COLORS.placeholder}
          autoCorrect={false}
          accessibilityLabel="Search for a place"
        />
        {query ? (
          <TouchableOpacity
            onPress={() => setQuery('')}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Text style={styles.clear}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {isLoadingAirports && airports.length === 0 ? (
          <Skeleton style={styles.airportsSkeleton} />
        ) : null}
        {airportsError ? (
          <View style={styles.airportsError}>
            <ErrorCard message={airportsError} onAction={fetchAirports} />
          </View>
        ) : null}
        {visibleSections.map((section, sectionIndex) => (
          <EnterView
            key={section.title}
            fromY={14}
            delay={120 + sectionIndex * 70}
          >
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.card}>
              {section.options.map((option, index) => (
                <TouchableOpacity
                  key={option.id}
                  style={[styles.row, index > 0 && styles.rowBorder]}
                  onPress={() => onSelect(option.place)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <View style={styles.pin}>
                    {option.code ? (
                      <Text style={styles.code}>{option.code}</Text>
                    ) : (
                      <View style={styles.pinDot} />
                    )}
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{option.title}</Text>
                    <Text style={styles.rowSubtitle}>{option.subtitle}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </EnterView>
        ))}
        {visibleSections.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No matching place</Text>
            <Text style={styles.emptyText}>
              Try an airport, hotel or landmark name
              {supportPhone ? `, or call us at ${supportPhone}` : ''}.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    margin: 18,
    marginBottom: 4,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.brand,
    backgroundColor: COLORS.card,
  },
  input: { flex: 1, height: '100%', fontSize: 15.5, color: COLORS.ink },
  clear: { fontSize: 24, lineHeight: 28, color: COLORS.muted },
  // Wide screens: a centred 480 column (+ the side padding).
  content: {
    paddingHorizontal: 18,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.muted,
    marginTop: 18,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: '#EFEAE0' },
  pin: {
    width: 46,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandTint,
    justifyContent: 'center',
    alignItems: 'center',
  },
  code: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: COLORS.brandDark,
  },
  airportsSkeleton: { height: 220, borderRadius: 18, marginTop: 18 },
  airportsError: { marginTop: 18 },
  pinDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.brandDark,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 2,
  },
  rowSubtitle: { fontSize: 12.5, color: COLORS.muted },
  empty: { alignItems: 'center', paddingTop: 56, paddingHorizontal: 24 },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    color: COLORS.muted,
  },
});

export default PlaceSearchScreen;
