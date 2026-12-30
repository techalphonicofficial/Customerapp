/** Step 1 "Where": trip type, pickup, stops, drop-off (guide 10, 10a). */
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Airport, SavedAddress, TripType } from '../../store';
import { Segmented } from '../motion';
import { airportToPlace, PickedPlace } from '../PlaceSearchScreen';
import { Button, COLORS, EnterView, PressScale, Skeleton } from '../ui';
import {
  Draft,
  MAX_STOPS,
  SEARCHED_AIRPORT,
  StepError,
  StepFooter,
  StepLayout,
  styles as shared,
  TRIP_TYPE_TABS,
  UpdateDraft,
} from './shared';

/** Which box the place search fills. */
export type PlaceTarget =
  | { kind: 'pickup' }
  | { kind: 'dropoff' }
  | { kind: 'stop'; index: number }
  | { kind: 'newStop' }
  /** startAtAirport: the airport, from the search. */
  | { kind: 'airport' };

type StepWhereProps = {
  draft: Draft;
  update: UpdateDraft;
  tripTypes: TripType[];
  startAtAirport: boolean;
  airports: Airport[];
  isLoadingAirports: boolean;
  airportsError: string | null;
  onRetryAirports: () => void;
  /** Signed in only; empty for guests. */
  savedAddresses: SavedAddress[];
  error: string;
  onPickPlace: (target: PlaceTarget) => void;
  onNext: () => void;
};

const shortAirportName = (name: string) =>
  name.replace(/( International)? Airport$/, '');

/** Next stays grey until the places are set. */
export const whereProblem = (draft: Draft): string | null => {
  if (!draft.pickup) {
    return 'Choose your pickup location.';
  }
  if (draft.tripType === 'hourly') {
    return null;
  }
  if (!draft.dropoff) {
    return 'Choose your drop-off location.';
  }
  if (draft.pickup.address === draft.dropoff.address) {
    return 'Pickup and drop-off must be different places.';
  }
  return null;
};

const StepWhere = ({
  draft,
  update,
  tripTypes,
  startAtAirport,
  airports,
  isLoadingAirports,
  airportsError,
  onRetryAirports,
  savedAddresses,
  error,
  onPickPlace,
  onNext,
}: StepWhereProps) => {
  const hourly = draft.tripType === 'hourly';
  const problem = whereProblem(draft);
  // The airport is the pickup ("From the airport") or the drop-off.
  const fromAirport = hourly || draft.airportDirection === 'from';
  const chosenAirport =
    airports.find(airport => airport.code === draft.airportCode) ?? null;
  const isSearched = draft.airportCode === SEARCHED_AIRPORT;
  const searchedPlace = isSearched
    ? fromAirport
      ? draft.pickup
      : draft.dropoff
    : null;
  /** Shown in the locked airport row; null = no airport chosen yet. */
  const airportName = chosenAirport?.name ?? searchedPlace?.address ?? null;

  const changeTripType = (tripType: TripType) => {
    if (tripType !== 'hourly' || !startAtAirport || fromAirport) {
      update({ tripType });
      return;
    }
    // By the hour starts at the airport: the airport becomes the pickup.
    update({
      tripType,
      airportDirection: 'from',
      pickup: draft.dropoff,
      dropoff: null,
    });
  };

  const chooseAirport = (airport: Airport) => {
    const airportPlace = airportToPlace(airport);
    update(
      fromAirport
        ? { airportCode: airport.code, pickup: airportPlace }
        : { airportCode: airport.code, dropoff: airportPlace },
    );
  };

  const chooseDirection = (direction: 'from' | 'to') => {
    if (direction === draft.airportDirection) {
      return;
    }
    // The airport and the other place change sides.
    update({
      airportDirection: direction,
      pickup: draft.dropoff,
      dropoff: draft.pickup,
    });
  };

  /** A saved place fills the first empty box (never the airport). */
  const pickSaved = (saved: SavedAddress) => {
    const picked: PickedPlace = {
      address: saved.address,
      lat: saved.lat,
      lng: saved.lng,
      ...(saved.country ? { country: saved.country } : {}),
    };
    if (startAtAirport) {
      if (hourly) {
        return; // the airport is the only place of an hourly trip
      }
      update(fromAirport ? { dropoff: picked } : { pickup: picked });
    } else if (!draft.pickup) {
      update({ pickup: picked });
    } else if (!hourly) {
      update({ dropoff: picked });
    } else {
      update({ pickup: picked });
    }
  };

  const placeRow = (
    target: PlaceTarget,
    label: string,
    value: PickedPlace | null,
    placeholder: string,
    marker: 'dot' | 'square' | 'stop',
    onRemove?: () => void,
    locked = false,
  ) => (
    <View style={styles.placeLine}>
      <TouchableOpacity
        style={styles.placeRow}
        onPress={() => onPickPlace(target)}
        disabled={locked}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value?.address ?? placeholder}`}
      >
        <View
          style={
            marker === 'dot'
              ? styles.pickupDot
              : marker === 'square'
              ? styles.dropoffSquare
              : styles.stopDot
          }
        />
        <View style={shared.flex}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <Text
            style={[styles.fieldValue, !value && styles.fieldPlaceholder]}
            numberOfLines={2}
          >
            {value?.address ?? placeholder}
          </Text>
        </View>
      </TouchableOpacity>
      {onRemove ? (
        <TouchableOpacity
          style={styles.remove}
          onPress={onRemove}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label.toLowerCase()}`}
        >
          <Text style={styles.removeText}>✕</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const stopRows = () =>
    hourly
      ? null
      : draft.stops.map((stop, index) => (
          <React.Fragment key={`stop-${index}`}>
            <View style={shared.divider} />
            {placeRow(
              { kind: 'stop', index },
              `STOP ${index + 1}`,
              stop,
              'Choose the stop',
              'stop',
              () =>
                update({ stops: draft.stops.filter((_, i) => i !== index) }),
            )}
          </React.Fragment>
        ));

  const addStop =
    !hourly && draft.stops.length < MAX_STOPS ? (
      <Button
        label="+ Add stop"
        variant="text"
        size="sm"
        onPress={() => onPickPlace({ kind: 'newStop' })}
        style={styles.addStop}
      />
    ) : null;

  const airportButtons = () => (
    <>
      <Text style={styles.groupTitle}>Which airport?</Text>
      <PressScale
        style={[styles.airportSearch, isSearched && styles.airportCardSelected]}
        onPress={() => onPickPlace({ kind: 'airport' })}
        accessibilityLabel="Search another airport"
      >
        <Text
          style={[
            styles.airportSearchText,
            isSearched && styles.airportTextSelected,
          ]}
          numberOfLines={1}
        >
          {searchedPlace
            ? searchedPlace.address.split(',')[0]
            : 'Search another airport'}
        </Text>
        <Text
          style={[
            styles.airportSearchAction,
            isSearched && styles.airportTextSelected,
          ]}
        >
          {searchedPlace ? 'Change' : 'Search'}
        </Text>
      </PressScale>
      {airportsError && airports.length === 0 ? (
        <StepError message={airportsError} onRetry={onRetryAirports} />
      ) : (
        <ScrollView
          horizontal
          style={styles.airportScroll}
          contentContainerStyle={styles.airportContent}
          showsHorizontalScrollIndicator={false}
        >
          {airports.length === 0 && isLoadingAirports
            ? [0, 1, 2].map(item => (
                <Skeleton key={item} style={styles.airportSkeleton} />
              ))
            : airports.map((airport, index) => {
                const selected = airport.code === draft.airportCode;
                return (
                  <EnterView key={airport.code} fromX={20} delay={index * 60}>
                    <PressScale
                      style={[
                        styles.airportCard,
                        selected && styles.airportCardSelected,
                      ]}
                      onPress={() => chooseAirport(airport)}
                      accessibilityLabel={airport.name}
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.airportCode,
                          selected && styles.airportTextSelected,
                        ]}
                      >
                        {airport.code}
                      </Text>
                      <Text
                        style={[
                          styles.airportName,
                          selected && styles.airportTextSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {shortAirportName(airport.name)}
                      </Text>
                    </PressScale>
                  </EnterView>
                );
              })}
        </ScrollView>
      )}
    </>
  );

  const renderAirportMode = () => (
    <>
      {airportButtons()}
      {airportName ? (
        <EnterView fromY={16}>
          {hourly ? null : (
            <Segmented
              style={styles.segments}
              items={[
                { key: 'from' as const, label: 'From the airport' },
                { key: 'to' as const, label: 'To the airport' },
              ]}
              value={draft.airportDirection}
              onChange={chooseDirection}
            />
          )}
          <View style={styles.card}>
            {fromAirport ? (
              <>
                {placeRow(
                  { kind: 'pickup' },
                  'FROM',
                  draft.pickup,
                  airportName,
                  'dot',
                  undefined,
                  true,
                )}
                {stopRows()}
                {hourly ? null : (
                  <>
                    <View style={shared.divider} />
                    {placeRow(
                      { kind: 'dropoff' },
                      'TO',
                      draft.dropoff,
                      'Where are you going?',
                      'square',
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                {placeRow(
                  { kind: 'pickup' },
                  'FROM',
                  draft.pickup,
                  'Where should we pick you up?',
                  'dot',
                )}
                {stopRows()}
                <View style={shared.divider} />
                {placeRow(
                  { kind: 'dropoff' },
                  'TO',
                  draft.dropoff,
                  airportName,
                  'square',
                  undefined,
                  true,
                )}
              </>
            )}
          </View>
          {addStop}
        </EnterView>
      ) : null}
    </>
  );

  const renderAirportPicks = () => {
    // Quick airport buttons for the first empty place.
    const target = !draft.pickup
      ? 'pickup'
      : !hourly && !draft.dropoff
      ? 'dropoff'
      : null;
    if (!target || airports.length === 0) {
      return null;
    }
    return (
      <View style={styles.quickPicks}>
        <Text style={styles.quickTitle}>
          {target === 'pickup' ? 'AIRPORT PICKUP' : 'AIRPORT DROP-OFF'}
        </Text>
        <ScrollView
          horizontal
          style={styles.airportScroll}
          contentContainerStyle={styles.airportContent}
          showsHorizontalScrollIndicator={false}
        >
          {airports
            .filter(airport => airport.name !== draft.pickup?.address)
            .map(airport => (
              <PressScale
                key={`${target}-${airport.code}`}
                style={styles.airportCard}
                onPress={() =>
                  update(
                    target === 'pickup'
                      ? { pickup: airportToPlace(airport) }
                      : { dropoff: airportToPlace(airport) },
                  )
                }
                accessibilityLabel={airport.name}
              >
                <Text style={styles.airportCode}>{airport.code}</Text>
                <Text style={styles.airportName} numberOfLines={1}>
                  {shortAirportName(airport.name)}
                </Text>
              </PressScale>
            ))}
        </ScrollView>
      </View>
    );
  };

  const renderPlaces = () => (
    <>
      <View style={styles.card}>
        {placeRow(
          { kind: 'pickup' },
          'FROM',
          draft.pickup,
          'Where should we pick you up?',
          'dot',
        )}
        {stopRows()}
        {hourly ? null : (
          <>
            <View style={shared.divider} />
            {placeRow(
              { kind: 'dropoff' },
              'TO',
              draft.dropoff,
              'Where are you going?',
              'square',
            )}
          </>
        )}
        {!hourly && draft.stops.length === 0 ? (
          <TouchableOpacity
            style={styles.swap}
            onPress={() =>
              update({ pickup: draft.dropoff, dropoff: draft.pickup })
            }
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Swap pickup and drop-off"
          >
            <Text style={styles.swapText}>⇅</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {addStop}
      {renderAirportPicks()}
    </>
  );

  return (
    <StepLayout
      footer={<StepFooter onPress={onNext} disabled={problem !== null} />}
    >
      {tripTypes.length > 1 ? (
        <Segmented
          style={styles.segments}
          items={tripTypes.map(key => ({ key, label: TRIP_TYPE_TABS[key] }))}
          value={draft.tripType}
          onChange={changeTripType}
        />
      ) : null}

      {startAtAirport ? renderAirportMode() : renderPlaces()}

      {savedAddresses.length > 0 &&
      (!startAtAirport || (airportName && !hourly)) ? (
        <View style={styles.saved}>
          <Text style={styles.quickTitle}>SAVED PLACES</Text>
          <View style={styles.savedChips}>
            {savedAddresses.map(saved => (
              <PressScale
                key={saved.id}
                style={styles.savedChip}
                onPress={() => pickSaved(saved)}
                accessibilityLabel={`${saved.label}, ${saved.address}`}
              >
                <Text style={styles.savedLabel} numberOfLines={1}>
                  {saved.label}
                </Text>
                <Text style={styles.savedAddress} numberOfLines={1}>
                  {saved.address}
                </Text>
              </PressScale>
            ))}
          </View>
        </View>
      ) : null}

      <StepError message={error} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  segments: { marginBottom: 16 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 16,
  },
  placeLine: { flexDirection: 'row', alignItems: 'center' },
  placeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 12,
    paddingRight: 48,
  },
  pickupDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.brand,
  },
  stopDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.muted,
    marginHorizontal: 1,
  },
  dropoffSquare: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: COLORS.gold,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 3,
  },
  fieldValue: { fontSize: 15.5, fontWeight: '600', color: COLORS.ink },
  fieldPlaceholder: { fontWeight: '400', color: COLORS.placeholder },
  remove: {
    position: 'absolute',
    right: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeText: { fontSize: 13, fontWeight: '700', color: COLORS.muted },
  swap: {
    position: 'absolute',
    right: 14,
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  swapText: { fontSize: 17, lineHeight: 21, color: COLORS.ink },
  addStop: { marginVertical: 6 },
  groupTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 12,
  },
  quickPicks: { marginTop: 6 },
  quickTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 10,
    marginLeft: 4,
  },
  airportSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 52,
    marginBottom: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.card,
  },
  airportSearchText: { flex: 1, fontSize: 15, color: COLORS.ink },
  airportSearchAction: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.brandDark,
  },
  airportScroll: { marginHorizontal: -18, marginBottom: 18 },
  airportContent: { paddingHorizontal: 18, gap: 10 },
  airportSkeleton: { width: 150, height: 68, borderRadius: 16 },
  airportCard: {
    minWidth: 120,
    height: 68,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.brandTint,
  },
  airportCardSelected: {
    backgroundColor: COLORS.brand,
    borderColor: COLORS.brand,
  },
  airportCode: { fontSize: 17, fontWeight: '700', color: COLORS.brandDark },
  airportName: { fontSize: 12.5, color: COLORS.text, marginTop: 2 },
  airportTextSelected: { color: COLORS.goldLight },
  saved: { marginTop: 10 },
  savedChips: { gap: 8 },
  savedChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  savedLabel: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  savedAddress: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
});

export default StepWhere;
