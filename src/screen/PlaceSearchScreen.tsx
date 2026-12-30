import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import {
  Airport,
  Place,
  useAppConfigStore,
  useAuthStore,
  useBookingStore,
} from '../store';
import { looksLikeAirport } from './booking/flights';
import {
  Button,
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

// Shown before typing, and to guests: address search needs a signed-in customer.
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

type FoundPlace = Place & {
  kind: 'airport' | 'saved' | 'recent' | 'google';
  label: string | null;
};

const MIN_LETTERS = 3;
/** Wait for a pause in typing: every search costs money. */
const TYPING_MS = 500;

/** Address search on our API (Google behind it), for signed-in customers. */
const useAddressSearch = (query: string) => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const [found, setFound] = useState<{ q: string; places: FoundPlace[] }>();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();
  const active = isAuthenticated && q.length >= MIN_LETTERS;

  useEffect(() => {
    setError(null);
    if (!active) {
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      apiClient
        .get<{ data: FoundPlace[] }>(
          `${ENDPOINTS.PLACES}?q=${encodeURIComponent(q)}`,
        )
        .then(response => current && setFound({ q, places: response.data }))
        .catch((err: unknown) => {
          if (current) {
            setError(
              err instanceof ApiError
                ? err.message
                : 'Address search is not working right now.',
            );
          }
        });
    }, TYPING_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [active, q, attempt]);

  return {
    active,
    places: active && found ? found.places : [],
    searching: active && !error && found?.q !== q,
    error,
    retry: () => setAttempt(value => value + 1),
  };
};

type PlaceSearchScreenProps = {
  title: string;
  initialQuery?: string;
  onSelect: (place: PickedPlace) => void;
  onBack: () => void;
  /** "Which airport?": airports only, also ones the office's list misses. */
  airportsOnly?: boolean;
  /** Guests: the address search needs an account. */
  onOpenLogin?: () => void;
};

const PlaceSearchScreen = ({
  title,
  initialQuery = '',
  onSelect,
  onBack,
  airportsOnly = false,
  onOpenLogin,
}: PlaceSearchScreenProps) => {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState(initialQuery);
  const airports = useBookingStore(state => state.airports);
  const isLoadingAirports = useBookingStore(state => state.isLoadingAirports);
  const airportsError = useBookingStore(state => state.airportsError);
  const fetchAirports = useBookingStore(state => state.fetchAirports);
  const savedAddresses = useBookingStore(state => state.savedAddresses);
  // The search box goes away with the page; its keyboard must too.
  const handleSelect = (place: PickedPlace) => {
    Keyboard.dismiss();
    onSelect(place);
  };
  const supportPhone = useAppConfigStore(state => state.config.supportPhone);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);

  const allSections: { title: string; options: PlaceOption[] }[] = [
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
  const sections = airportsOnly
    ? allSections.filter(section => section.title === 'AIRPORTS')
    : allSections;

  // "montreal" finds its airport, not the city.
  const typed = query.trim();
  const search = useAddressSearch(
    airportsOnly && typed.length >= MIN_LETTERS && !/airport/i.test(typed)
      ? `${typed} airport`
      : query,
  );
  const known = new Set([
    ...savedAddresses.map(item => item.address),
    ...airports.map(a => a.name),
  ]);
  const isAirportResult = (place: FoundPlace) =>
    place.kind === 'airport' || looksLikeAirport(place.address);
  const addressOptions: PlaceOption[] = search.places
    .filter(place => !known.has(place.address))
    .filter(place => !airportsOnly || isAirportResult(place))
    .map(place => {
      const comma = place.address.indexOf(',');
      return {
        id: `${place.lat},${place.lng},${place.address}`,
        title: comma > 0 ? place.address.slice(0, comma) : place.address,
        subtitle: comma > 0 ? place.address.slice(comma + 1).trim() : '',
        place: {
          address: place.address,
          lat: place.lat,
          lng: place.lng,
          country: place.country,
          ...(isAirportResult(place) ? { isAirport: true } : {}),
        },
      };
    });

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
          placeholder={
            airportsOnly
              ? 'Airport name, city or code'
              : 'Search address, airport or hotel'
          }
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
                  onPress={() => handleSelect(option.place)}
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
        {addressOptions.length > 0 ? (
          <View>
            <Text style={styles.sectionTitle}>
              {airportsOnly ? 'MORE AIRPORTS' : 'ADDRESSES'}
            </Text>
            <View style={styles.card}>
              {addressOptions.map((option, index) => (
                <TouchableOpacity
                  key={option.id}
                  style={[styles.row, index > 0 && styles.rowBorder]}
                  onPress={() => handleSelect(option.place)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                >
                  <View style={styles.pin}>
                    <View style={styles.pinDot} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{option.title}</Text>
                    {option.subtitle ? (
                      <Text style={styles.rowSubtitle}>{option.subtitle}</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}
        {search.error ? (
          <View style={styles.airportsError}>
            <ErrorCard message={search.error} onAction={search.retry} />
          </View>
        ) : null}
        {search.searching && addressOptions.length === 0 ? (
          <Text style={styles.searching}>
            {airportsOnly ? 'Searching airports…' : 'Searching addresses…'}
          </Text>
        ) : null}
        {!isAuthenticated && onOpenLogin && typed ? (
          <View style={styles.signIn}>
            <Text style={styles.emptyText}>
              Sign in to search every address and airport on the map.
            </Text>
            <Button label="Sign in" size="sm" onPress={onOpenLogin} />
          </View>
        ) : null}
        {(isAuthenticated || !onOpenLogin) &&
        visibleSections.length === 0 &&
        addressOptions.length === 0 &&
        !search.searching &&
        !search.error ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No matching place</Text>
            <Text style={styles.emptyText}>
              {airportsOnly
                ? 'Try the city or the full airport name'
                : 'Try an airport, hotel or landmark name'}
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
  searching: { marginTop: 18, marginLeft: 4, color: COLORS.muted },
  signIn: { alignItems: 'center', gap: 12, paddingTop: 28 },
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
