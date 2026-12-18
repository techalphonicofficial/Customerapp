/**
 * Promo codes (see /docs/customer, section 10b-1). The server decides
 * everything: the app never checks a code and never works out a discount.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatMoney } from '../api';
import type { BookingPromo, QuoteOption, QuotePromo } from '../store';
import { Button, COLORS } from './ui';

const GREEN = COLORS.success;

/** Small note on one vehicle card, or null. */
export const promoNoteFor = (option: QuoteOption): string | null => {
  const promo = option.promo;
  if (!promo) {
    return null;
  }
  if (promo.applied) {
    // "Price on request": the code comes off the price the office sets.
    return option.booking === 'office_quote' ? 'Code will be applied' : null;
  }
  switch (promo.reason) {
    case 'promo_wrong_vehicle':
      return 'Code not valid for this vehicle';
    case 'promo_min_fare':
      return 'Code needs a higher fare';
    default:
      return null;
  }
};

/** A discount line of price.lines (shown green). */
export const isDiscountLine = (line: { code: string; amount: number }) =>
  line.code === 'discount';

/** "Promo WELCOME10  −$5.00" on a booking. */
export const BookingPromoRow = ({
  promo,
  compact,
}: {
  promo: BookingPromo;
  compact?: boolean;
}) => (
  <View style={[styles.savedRow, compact && styles.savedRowCompact]}>
    <Text style={[styles.savedText, compact && styles.savedTextCompact]}>
      Promo {promo.code}
    </Text>
    <Text style={[styles.savedText, compact && styles.savedTextCompact]}>
      −{formatMoney(Math.abs(promo.discount))}
    </Text>
  </View>
);

type PromoCodeBoxProps = {
  /** `promo` of the current quote (null/undefined when no code was sent). */
  quotePromo: QuotePromo | null | undefined;
  /** The code sent with the quotes now (null = none). */
  activeCode: string | null;
  /** The last code did not work: the server's message. */
  error: string;
  isApplying: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
};

/** "Have a promo code?" → field + Apply → "Code applied" + Remove. */
export const PromoCodeBox = ({
  quotePromo,
  activeCode,
  error,
  isApplying,
  onApply,
  onRemove,
}: PromoCodeBoxProps) => {
  const [isOpen, setIsOpen] = useState(Boolean(activeCode || error));
  const [text, setText] = useState(activeCode ?? '');
  const applied = Boolean(activeCode && quotePromo?.applied);

  useEffect(() => {
    if (error) {
      setIsOpen(true);
    }
  }, [error]);

  if (applied && quotePromo) {
    return (
      <View style={styles.applied}>
        <View style={styles.check}>
          <Text style={styles.checkText}>✓</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.appliedTitle}>
            Code applied · {quotePromo.code}
          </Text>
          {quotePromo.description ? (
            <Text style={styles.appliedText}>{quotePromo.description}</Text>
          ) : null}
        </View>
        <Button
          variant="text"
          tone="danger"
          size="sm"
          label="Remove"
          loading={isApplying}
          onPress={() => {
            setText('');
            onRemove();
          }}
        />
      </View>
    );
  }

  if (!isOpen) {
    return (
      <Button
        variant="text"
        style={styles.link}
        label="Have a promo code?"
        onPress={() => setIsOpen(true)}
      />
    );
  }

  const code = text.trim();
  const canApply = code.length > 0 && !isApplying;
  return (
    <View style={styles.box}>
      <Text style={styles.label}>PROMO CODE</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, error ? styles.inputError : null]}
          value={text}
          onChangeText={setText}
          placeholder="Enter code"
          placeholderTextColor={COLORS.placeholder}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={() => canApply && onApply(code)}
          editable={!isApplying}
          accessibilityLabel="Promo code"
        />
        <Button
          variant="dark"
          label="Apply"
          onPress={() => onApply(code)}
          loading={isApplying}
          disabled={code.length === 0}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  link: { alignSelf: 'center' },
  box: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 14,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    backgroundColor: COLORS.page,
    paddingHorizontal: 14,
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.ink,
  },
  inputError: { borderColor: COLORS.error },

  error: {
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.error,
    marginTop: 8,
  },
  applied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#BBE5C8',
    backgroundColor: '#EFFAF2',
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  appliedTitle: { fontSize: 14.5, fontWeight: '700', color: GREEN },
  appliedText: { fontSize: 13, color: COLORS.text, marginTop: 2 },

  savedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#EFFAF2',
  },
  savedRowCompact: {
    marginTop: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
  },
  savedText: { fontSize: 14, fontWeight: '700', color: GREEN },
  savedTextCompact: { fontSize: 12.5 },
});
