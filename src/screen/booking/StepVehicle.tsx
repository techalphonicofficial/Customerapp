/** Step 4 "Vehicle": one card per quote option (guide 10b, 10b-2). */
import React from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMoney } from '../../api';
import type { Quote, QuoteOption, Vehicle } from '../../store';
import { promoNoteFor } from '../promo';
import { Button, COLORS, EnterView, ErrorCard, useKeyboardSpace } from '../ui';
import VehicleCard, { VehicleCardSkeleton } from '../VehicleCard';
import { isSelectable, StepFooter, styles as shared } from './shared';

type StepVehicleProps = {
  quote: Quote | null;
  /** The quote is for the trip on screen (not an older one). */
  isFresh: boolean;
  isQuoting: boolean;
  error: string;
  onRetry: () => void;
  currency: string;
  selectedOption: QuoteOption | null;
  onSelect: (vehicleId: string) => void;
  onViewPhotos: (vehicle: Vehicle) => void;
  onEditTrip: () => void;
  onNext: () => void;
  top?: React.ReactNode;
};

const optionNote = (option: QuoteOption): string => {
  if (option.fit === 'too_small') {
    return 'Too small for your group';
  }
  if (option.booking === 'not_available') {
    return 'Not available for this trip';
  }
  if (option.fit === 'luggage_warning') {
    return 'Your luggage may not fit, choose a bigger vehicle';
  }
  if (option.booking === 'office_approval') {
    return 'The office will confirm';
  }
  return '';
};

const StepVehicle = ({
  quote,
  isFresh,
  isQuoting,
  error,
  onRetry,
  currency,
  selectedOption,
  onSelect,
  onViewPhotos,
  onEditTrip,
  onNext,
  top,
}: StepVehicleProps) => {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const options = quote
    ? [
        ...quote.options.filter(isSelectable),
        ...quote.options.filter(option => !isSelectable(option)),
      ]
    : [];

  const renderOption = ({
    item: option,
    index,
  }: {
    item: QuoteOption;
    index: number;
  }) => {
    const selectable = isSelectable(option);
    const note = optionNote(option);
    const promoNote = selectable ? promoNoteFor(option) : null;
    return (
      <EnterView fromY={24} delay={Math.min(index, 4) * 60}>
        <VehicleCard
          showFacilities
          vehicle={option.vehicle}
          selected={selectedOption?.vehicle.id === option.vehicle.id}
          disabled={!selectable}
          onPress={() => onSelect(option.vehicle.id)}
        >
          {note ? <Text style={styles.optionNote}>{note}</Text> : null}
          {promoNote ? (
            <Text
              style={[
                styles.optionNote,
                styles.promoNote,
                option.promo?.applied ? styles.promoNoteApplied : null,
              ]}
            >
              {promoNote}
            </Text>
          ) : null}
          {selectable ? (
            <View style={styles.optionFooter}>
              <Button
                label="View photos"
                variant="text"
                size="sm"
                onPress={() => onViewPhotos(option.vehicle)}
                style={styles.photosButton}
              />
              {option.price && option.booking !== 'office_quote' ? (
                <Text style={styles.optionPrice}>
                  {formatMoney(option.price.total)}
                  <Text style={styles.optionCurrency}> {currency}</Text>
                </Text>
              ) : (
                <Text style={styles.optionOnRequest}>Price on request</Text>
              )}
            </View>
          ) : null}
        </VehicleCard>
      </EnterView>
    );
  };

  const showOptions = Boolean(quote) && (isFresh || isQuoting);

  return (
    <View style={[shared.flex, { marginBottom: keyboard }]}>
      {top}
      <FlatList
        style={shared.flex}
        data={showOptions ? options : []}
        keyExtractor={option => option.vehicle.id}
        renderItem={renderOption}
        contentContainerStyle={[shared.content, styles.optionList]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isQuoting ? (
            <View style={styles.optionList}>
              <VehicleCardSkeleton />
              <VehicleCardSkeleton />
              <VehicleCardSkeleton />
            </View>
          ) : error ? (
            <ErrorCard message={error} onAction={onRetry} />
          ) : quote ? (
            <ErrorCard
              message="No vehicles are available for this trip."
              actionLabel="Edit trip"
              onAction={onEditTrip}
            />
          ) : undefined
        }
      />
      <View
        style={[shared.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        <StepFooter
          onPress={onNext}
          disabled={!selectedOption || !isFresh}
          priceLabel={selectedOption?.vehicle.name ?? 'Choose a vehicle'}
          priceText={
            !selectedOption
              ? ''
              : selectedOption.price &&
                selectedOption.booking !== 'office_quote'
              ? `${formatMoney(selectedOption.price.total)} ${currency}`
              : 'Price on request'
          }
          pricing={isQuoting}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  optionList: { gap: 16 },
  optionNote: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.brandDark,
    marginTop: 8,
  },
  promoNote: { color: COLORS.muted, fontWeight: '500' },
  promoNoteApplied: { color: COLORS.success, fontWeight: '600' },
  optionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  photosButton: { paddingHorizontal: 0 },
  optionPrice: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  optionCurrency: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  optionOnRequest: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
});

export default StepVehicle;
