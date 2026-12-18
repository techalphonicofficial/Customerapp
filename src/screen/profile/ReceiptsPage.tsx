// Profile → Receipts & invoices (guide 14e).
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatMoney } from '../../api';
import { useAppConfigStore, useProfileStore } from '../../store';
import type { PayMethod, ReceiptRow } from '../../store';
import { Button, COLORS, ErrorCard, Skeleton } from '../ui';
import { Message, Note, ProfilePage, profileStyles } from './parts';

const PAY_LABELS: Record<PayMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  in_car: 'Pay in car',
  invoice: 'Company invoice',
};

type CardMessage = { text: string; tone: 'success' | 'error' };

const Line = ({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) => (
  <View style={styles.line}>
    <Text style={[styles.lineLabel, strong && styles.strong]}>{label}</Text>
    <Text style={[styles.lineValue, strong && styles.strong]}>{value}</Text>
  </View>
);

const ReceiptCard = ({
  receipt,
  timezone,
  sending,
  message,
  onOpen,
  onEmail,
}: {
  receipt: ReceiptRow;
  timezone: string;
  sending: boolean;
  message: CardMessage | undefined;
  onOpen: () => void;
  onEmail: () => void;
}) => {
  const payLabel = PAY_LABELS[receipt.paymentMethod] ?? receipt.paymentMethod;
  return (
    <View style={profileStyles.card}>
      <Text style={styles.number}>
        {receipt.number ? `Trip ${receipt.number}` : 'Trip'}
      </Text>
      <Text style={styles.date}>
        {formatDateTime(receipt.pickupAt, timezone)}
      </Text>
      {receipt.from ? <Text style={styles.place}>{receipt.from}</Text> : null}
      {receipt.to ? (
        <Text style={styles.place}>{`→ ${receipt.to}`}</Text>
      ) : null}
      {receipt.vehicle ? (
        <Text style={styles.meta}>{receipt.vehicle}</Text>
      ) : null}
      <Text style={styles.meta}>
        {`Paid with: ${payLabel}${receipt.card ? ` · ${receipt.card}` : ''}`}
      </Text>

      <View style={styles.money}>
        <Line
          label="Total"
          value={
            receipt.total === null
              ? 'Price on request'
              : formatMoney(receipt.total)
          }
          strong
        />
        <Line label="Paid" value={formatMoney(receipt.paid)} />
        {receipt.refunded > 0 ? (
          <Line label="Refunded" value={formatMoney(receipt.refunded)} />
        ) : null}
        {receipt.cancellationFee !== null && receipt.cancellationFee > 0 ? (
          <Line
            label="Cancellation fee"
            value={formatMoney(receipt.cancellationFee)}
          />
        ) : null}
        {receipt.promo ? (
          <Line
            label={`Promo ${receipt.promo.code}`}
            value={`−${formatMoney(receipt.promo.discount)}`}
          />
        ) : null}
      </View>

      <View style={styles.buttons}>
        <Button
          variant="secondary"
          size="sm"
          label="Open trip"
          onPress={onOpen}
        />
        <Button
          variant="secondary"
          size="sm"
          label="Email receipt"
          onPress={onEmail}
          loading={sending}
        />
      </View>
      {message ? <Message text={message.text} tone={message.tone} /> : null}
    </View>
  );
};

export default function ReceiptsPage({
  onBack,
  onOpenTrip,
}: {
  onBack: () => void;
  onOpenTrip: (bookingId: string) => void;
}) {
  const receipts = useProfileStore(state => state.receipts);
  const fetchReceipts = useProfileStore(state => state.fetchReceipts);
  const emailReceipt = useProfileStore(state => state.emailReceipt);
  const timezone = useAppConfigStore(state => state.config.timezone);

  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<Record<string, CardMessage>>({});

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  const refresh = async () => {
    setRefreshing(true);
    await fetchReceipts();
    setRefreshing(false);
  };

  const sendEmail = async (id: string) => {
    setSending(prev => ({ ...prev, [id]: true }));
    setMessages(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    const result = await emailReceipt(id);
    let message: CardMessage;
    if (result.ok) {
      message = { text: `Sent to ${result.data}`, tone: 'success' };
    } else if (result.code === 'no_email') {
      message = {
        text: 'Add an email in Personal details first.',
        tone: 'error',
      };
    } else if (result.code === 'rate_limited') {
      message = { text: 'Please try again later.', tone: 'error' };
    } else {
      message = { text: result.message, tone: 'error' };
    }
    setSending(prev => ({ ...prev, [id]: false }));
    setMessages(prev => ({ ...prev, [id]: message }));
  };

  const firstLoad = !receipts.isLoaded && receipts.data.length === 0;

  return (
    <ProfilePage
      title="Receipts"
      eyebrow="Profile"
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {firstLoad ? (
        <>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}

      {receipts.error && receipts.data.length === 0 ? (
        <ErrorCard message={receipts.error} onAction={() => fetchReceipts()} />
      ) : null}

      {receipts.isLoaded && !receipts.error && receipts.data.length === 0 ? (
        <Note>
          No receipts yet. They appear once a trip is paid or finished.
        </Note>
      ) : null}

      {receipts.data.map(receipt => (
        <ReceiptCard
          key={receipt.id}
          receipt={receipt}
          timezone={timezone}
          sending={Boolean(sending[receipt.id])}
          message={messages[receipt.id]}
          onOpen={() => onOpenTrip(receipt.id)}
          onEmail={() => sendEmail(receipt.id)}
        />
      ))}

      {receipts.error && receipts.data.length > 0 ? (
        <ErrorCard
          message={receipts.error}
          onAction={() => fetchReceipts(Boolean(receipts.nextCursor))}
        />
      ) : null}

      {receipts.nextCursor ? (
        <Button
          variant="secondary"
          size="sm"
          style={styles.loadMore}
          label="Load more"
          onPress={() => fetchReceipts(true)}
          loading={receipts.isLoading && !refreshing}
        />
      ) : null}
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  skeleton: { height: 220, borderRadius: 20 },
  number: { fontSize: 16, fontWeight: '700', color: COLORS.ink },
  date: { fontSize: 13.5, color: COLORS.muted, marginTop: 2, marginBottom: 8 },
  place: { fontSize: 14.5, color: COLORS.text, lineHeight: 20 },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  money: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 4,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  lineLabel: { flex: 1, fontSize: 14, color: COLORS.text },
  lineValue: { fontSize: 14, color: COLORS.text },
  strong: { fontWeight: '700', color: COLORS.ink },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  loadMore: { alignSelf: 'center' },
});
