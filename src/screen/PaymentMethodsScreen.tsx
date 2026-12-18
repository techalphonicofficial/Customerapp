import React, { useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PayMethod,
  SavedCard,
  useAppConfigStore,
  useAuthStore,
  useCardsStore,
  useProfileStore,
} from '../store';
import {
  BottomSheet,
  Button,
  ButtonRow,
  Chip,
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  Skeleton,
} from './ui';

type PaymentMethodsScreenProps = { onBack: () => void };

const expiryText = (card: SavedCard) =>
  card.expMonth && card.expYear
    ? `Expires ${String(card.expMonth).padStart(2, '0')}/${String(
        card.expYear,
      ).slice(-2)}`
    : '';

/** A small card-shaped badge with the brand name, e.g. VISA. */
const BrandIcon = ({ brand }: { brand: string | null }) => (
  <View style={styles.brand}>
    <Text style={styles.brandText} numberOfLines={1}>
      {(brand ?? 'card').replace(/_/g, ' ').toUpperCase().slice(0, 6)}
    </Text>
  </View>
);

const PAY_LABELS: Record<PayMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  in_car: 'Pay in car',
  invoice: 'Company invoice',
};

/**
 * Default way to pay (GET/PATCH /me/preferences): only the ways this
 * customer may use now. The booking screen starts with it.
 */
const DefaultPayment = () => {
  const preferences = useProfileStore(state => state.preferences.data);
  const fetchPreferences = useProfileStore(state => state.fetchPreferences);
  const savePreferences = useProfileStore(state => state.savePreferences);
  const [saving, setSaving] = useState<PayMethod | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchPreferences();
  }, [fetchPreferences]);

  if (!preferences || preferences.choices.paymentMethods.length === 0) {
    return null;
  }

  const choose = async (method: PayMethod) => {
    if (saving || method === preferences.defaultPaymentMethod) {
      return;
    }
    setSaving(method);
    setError('');
    const result = await savePreferences({ defaultPaymentMethod: method });
    setSaving(null);
    if (!result.ok) {
      setError(result.message);
    }
  };

  return (
    <View style={styles.defaultBox}>
      <Text style={styles.sectionLabel}>DEFAULT WAY TO PAY</Text>
      <View style={styles.chips}>
        {preferences.choices.paymentMethods.map(method => (
          <Chip
            key={method}
            label={PAY_LABELS[method] ?? method}
            selected={(saving ?? preferences.defaultPaymentMethod) === method}
            onPress={() => choose(method)}
          />
        ))}
      </View>
      <Text style={styles.defaultNote}>
        New bookings start with this. You can still change it when you book.
      </Text>
      {error ? <Text style={styles.defaultError}>{error}</Text> : null}
    </View>
  );
};

/**
 * Saved cards. There is no "Add card": the payment sheet saves cards while
 * paying for a trip.
 */
const PaymentMethodsScreen = ({ onBack }: PaymentMethodsScreenProps) => {
  const insets = useSafeAreaInsets();
  const cards = useCardsStore(state => state.cards);
  const isLoading = useCardsStore(state => state.isLoading);
  const isLoaded = useCardsStore(state => state.isLoaded);
  const error = useCardsStore(state => state.error);
  const removingId = useCardsStore(state => state.removingId);
  const fetchCards = useCardsStore(state => state.fetchCards);
  const removeCard = useCardsStore(state => state.removeCard);
  const [toRemove, setToRemove] = useState<SavedCard | null>(null);
  const [removeError, setRemoveError] = useState('');
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const cardsOn = useAppConfigStore(state =>
    state.config.booking.paymentMethods.includes('card'),
  );

  useEffect(() => {
    fetchCards();
  }, [fetchCards]);

  const handleRemove = async () => {
    const card = toRemove;
    setToRemove(null);
    if (!card) {
      return;
    }
    setRemoveError('');
    const result = await removeCard(card.id);
    if (!result.ok) {
      setRemoveError(result.message);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <PageHeader
        title="Payment methods"
        eyebrow={cardsOn ? 'SAVED CARDS' : undefined}
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isLoading && isLoaded}
            onRefresh={fetchCards}
            tintColor={COLORS.brand}
            colors={[COLORS.brand]}
          />
        }
      >
        {isAuthenticated ? <DefaultPayment /> : null}
        {cardsOn || cards.length > 0 ? (
          <Text style={styles.sectionLabel}>SAVED CARDS</Text>
        ) : null}
        {removeError ? <ErrorCard message={removeError} /> : null}
        {error ? <ErrorCard message={error} onAction={fetchCards} /> : null}

        {!isLoaded && cardsOn ? (
          <>
            <Skeleton style={styles.skeleton} />
            <Skeleton style={styles.skeleton} />
          </>
        ) : null}

        {isLoaded && !error && cardsOn && cards.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              No saved cards. Your card is saved when you pay for a trip.
            </Text>
          </View>
        ) : null}

        {cards.map((card, index) => (
          <EnterView key={card.id} fromY={18} delay={Math.min(index, 5) * 60}>
            <View style={styles.card}>
              <BrandIcon brand={card.brand} />
              <View style={styles.cardTexts}>
                <Text style={styles.cardLabel}>{card.label}</Text>
                {expiryText(card) ? (
                  <Text style={styles.cardMeta}>{expiryText(card)}</Text>
                ) : null}
              </View>
              <Button
                variant="text"
                tone="danger"
                size="sm"
                label="Remove"
                accessibilityLabel={`Remove ${card.label}`}
                loading={removingId === card.id}
                disabled={removingId !== null && removingId !== card.id}
                onPress={() => setToRemove(card)}
              />
            </View>
          </EnterView>
        ))}
      </ScrollView>

      <BottomSheet
        scroll
        visible={toRemove !== null}
        onBack={() => setToRemove(null)}
      >
        <Text style={styles.sheetTitle}>Remove this card?</Text>
        <Text style={styles.sheetText}>
          {toRemove?.label} will be removed from your account.
        </Text>
        <ButtonRow>
          <Button
            variant="secondary"
            fullWidth
            label="Keep card"
            onPress={() => setToRemove(null)}
          />
          <Button
            variant="danger"
            fullWidth
            label="Remove card"
            onPress={handleRemove}
          />
        </ButtonRow>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  defaultBox: { marginBottom: 6 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.muted,
    marginBottom: 8,
    marginLeft: 4,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  defaultNote: { fontSize: 13, color: COLORS.muted, marginTop: 8 },
  defaultError: { fontSize: 13.5, color: COLORS.error, marginTop: 6 },
  root: { flex: 1, backgroundColor: COLORS.page },
  // Wide screens: a centred column, 480 wide inside the padding.
  content: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
    padding: 18,
    gap: 12,
  },
  skeleton: { height: 76, borderRadius: 20 },
  empty: {
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  emptyText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.muted,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  brand: {
    width: 52,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: COLORS.goldLight,
  },
  cardTexts: { flex: 1 },
  cardLabel: { fontSize: 15.5, fontWeight: '700', color: COLORS.ink },
  cardMeta: { fontSize: 13, color: COLORS.muted, marginTop: 3 },

  sheetTitle: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  sheetText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.muted,
    marginTop: 6,
    marginBottom: 20,
  },
});

export default PaymentMethodsScreen;
