/**
 * Card money when cancelling, and refunds on the trip screen
 * (see /docs/customer, section 11d). The office sets every rule (refund at
 * once, after some days, or after checking it): the app only shows what the
 * API returns and never works anything out itself.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MONTHS, toLocalTime } from '../api';
import type { BookingPayment, BookingRefund, CancelMoney } from '../store';
import { moneyText } from './payments';
import { COLORS } from './ui';

/** Up to this far ahead a refund counts as "at once". */
const AT_ONCE_MS = 10 * 60000;

/** "Dec 18" in the business timezone. */
const dayText = (iso: string, timezone: string) => {
  const t = toLocalTime(new Date(iso), timezone);
  return `${MONTHS[t.month - 1]} ${t.day}`;
};

const startsAtOnce = (iso: string | null) =>
  !iso || new Date(iso).getTime() - Date.now() <= AT_ONCE_MS;

type Line = { key: string; text: string; tone?: 'good' | 'cost' };

/** What cancelling now does to the card, one line each. */
const cancelMoneyLines = (
  money: CancelMoney,
  currency: string,
  timezone: string,
): Line[] => {
  const lines: Line[] = [];
  if (money.refund > 0) {
    const to = money.card ? ` to ${money.card}` : ' to your card';
    const when = !money.automatic
      ? 'after the office checks it'
      : startsAtOnce(money.refundStartsAt)
      ? 'at once'
      : `from ${dayText(money.refundStartsAt!, timezone)}`;
    lines.push({
      key: 'refund',
      text: `${moneyText(money.refund, currency)} back${to}, ${when}.`,
      tone: 'good',
    });
    if (money.refundTime) {
      lines.push({
        key: 'time',
        text: `It can take ${money.refundTime} to show.`,
      });
    }
  }
  if (money.release > 0) {
    lines.push({
      key: 'release',
      text: `${moneyText(
        money.release,
        currency,
      )} held on your card is let go.`,
      tone: 'good',
    });
  }
  if (money.charge > 0) {
    lines.push({
      key: 'charge',
      text: `${moneyText(money.charge, currency)} is charged for the fee.`,
      tone: 'cost',
    });
  }
  return lines;
};

/** Cancel sheet: "$X back to Visa •••• 4242, at once." … */
export const CancelMoneyInfo = ({
  money,
  currency,
  timezone,
}: {
  money: CancelMoney | null | undefined;
  currency: string;
  timezone: string;
}) => {
  if (!money) {
    return null;
  }
  const lines = cancelMoneyLines(money, currency, timezone);
  if (lines.length === 0) {
    return null;
  }
  return (
    <View style={styles.moneyBox}>
      <Text style={styles.label}>YOUR CARD</Text>
      {lines.map(line => (
        <View key={line.key} style={styles.moneyRow}>
          <View
            style={[
              styles.dot,
              line.tone === 'good' && styles.dotGood,
              line.tone === 'cost' && styles.dotCost,
            ]}
          />
          <Text style={[styles.moneyText, !line.tone && styles.moneyTextMuted]}>
            {line.text}
          </Text>
        </View>
      ))}
    </View>
  );
};

const REFUND_STATUS: Record<
  BookingRefund['status'],
  { text: string; tone: 'wait' | 'good' | 'bad' }
> = {
  pending: { text: 'On its way', tone: 'wait' },
  succeeded: { text: 'Refunded to your card', tone: 'good' },
  failed: {
    text: 'Refund problem: the office will contact you',
    tone: 'bad',
  },
};

/** Trip screen: a refund owed but not sent yet, and every refund made. */
export const RefundStatusCard = ({
  payment,
  currency,
  timezone,
}: {
  payment: BookingPayment | null | undefined;
  currency: string;
  timezone: string;
}) => {
  const refunds = payment?.refunds ?? [];
  const waiting = payment?.refundWaiting ?? null;
  if (!payment || (refunds.length === 0 && !waiting)) {
    return null;
  }

  const waitingText = waiting
    ? waiting.needsApproval
      ? `The office is checking your refund of ${moneyText(
          waiting.amount,
          currency,
        )}.`
      : waiting.startsAt
      ? `Refund of ${moneyText(waiting.amount, currency)} starts on ${dayText(
          waiting.startsAt,
          timezone,
        )}.`
      : `Refund of ${moneyText(waiting.amount, currency)} will be sent soon.`
    : null;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>REFUNDS</Text>

      {waitingText ? (
        <View style={[styles.waiting, refunds.length > 0 && styles.spaced]}>
          <Text style={styles.waitingText}>{waitingText}</Text>
        </View>
      ) : null}

      {refunds.map((refund, index) => {
        const status = REFUND_STATUS[refund.status] ?? REFUND_STATUS.pending;
        return (
          <View
            key={`${refund.at}-${index}`}
            style={[styles.refund, index > 0 && styles.refundBorder]}
          >
            <View style={styles.refundTop}>
              <Text style={styles.refundAmount}>
                {moneyText(refund.amount, currency)}
              </Text>
              <View
                style={[
                  styles.pill,
                  status.tone === 'good' && styles.pillGood,
                  status.tone === 'bad' && styles.pillBad,
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    status.tone === 'good' && styles.pillTextGood,
                    status.tone === 'bad' && styles.pillTextBad,
                  ]}
                >
                  {status.text}
                </Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {dayText(refund.at, timezone)}
              {payment.card ? ` · ${payment.card}` : ''}
              {refund.reason ? ` · ${refund.reason}` : ''}
            </Text>
            {refund.status === 'succeeded' && payment.refundTime ? (
              <Text style={styles.meta}>
                It can take {payment.refundTime} to show.
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 8,
  },
  moneyBox: {
    backgroundColor: COLORS.fill,
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
    gap: 8,
  },
  moneyRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
    backgroundColor: COLORS.placeholder,
  },
  dotGood: { backgroundColor: COLORS.success },
  dotCost: { backgroundColor: COLORS.error },
  moneyText: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
    color: COLORS.ink,
  },
  moneyTextMuted: { fontWeight: '400', color: COLORS.muted },
  waiting: {
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 14,
    padding: 12,
  },
  spaced: { marginBottom: 6 },
  waitingText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: COLORS.brandDark,
  },
  refund: { paddingVertical: 10 },
  refundBorder: { borderTopWidth: 1, borderTopColor: COLORS.line },
  refundTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  refundAmount: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  pill: {
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: COLORS.brandTint,
  },
  pillGood: { backgroundColor: '#EFFAF2' },
  pillBad: { backgroundColor: COLORS.errorTint },
  pillText: { fontSize: 12, fontWeight: '700', color: COLORS.brandDark },
  pillTextGood: { color: COLORS.success },
  pillTextBad: { color: COLORS.error },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
});
