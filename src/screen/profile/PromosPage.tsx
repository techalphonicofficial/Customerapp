// Profile → Promotions & coupons (guide 14f).
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime, formatMoney } from '../../api';
import { useAppConfigStore, useProfileStore } from '../../store';
import type { AvailablePromo, UsedPromo } from '../../store';
import { Button, COLORS, ErrorCard, Skeleton } from '../ui';
import {
  Divider,
  Group,
  Note,
  ProfilePage,
  profileStyles,
  SectionLabel,
} from './parts';

const PromoCard = ({
  promo,
  timezone,
  onUse,
}: {
  promo: AvailablePromo;
  timezone: string;
  onUse: () => void;
}) => (
  <View style={profileStyles.card}>
    {promo.title ? <Text style={styles.title}>{promo.title}</Text> : null}
    <Text style={styles.code} selectable>
      {promo.code}
    </Text>
    {promo.offer ? <Text style={styles.offer}>{promo.offer}</Text> : null}
    {promo.terms.map((term, index) => (
      <Text key={`${index}-${term}`} style={styles.term}>
        {`• ${term}`}
      </Text>
    ))}
    {promo.endsAt || promo.usesLeft !== null ? (
      <View style={styles.facts}>
        {promo.endsAt ? (
          <Text style={styles.fact}>
            {`Ends ${formatDateTime(promo.endsAt, timezone)}`}
          </Text>
        ) : null}
        {promo.usesLeft !== null ? (
          <Text style={styles.fact}>
            {`${promo.usesLeft} ${promo.usesLeft === 1 ? 'use' : 'uses'} left`}
          </Text>
        ) : null}
      </View>
    ) : null}
    <Button label="Use" size="sm" onPress={onUse} style={styles.use} />
  </View>
);

const UsedRow = ({ used, timezone }: { used: UsedPromo; timezone: string }) => (
  <View style={[styles.usedRow, !used.counts && styles.usedMuted]}>
    <View style={styles.usedText}>
      <Text style={styles.usedCode}>{used.code}</Text>
      <Text style={styles.usedSub}>
        {`${used.number ? `Trip ${used.number} · ` : ''}${formatDateTime(
          used.pickupAt,
          timezone,
        )}`}
      </Text>
      {!used.counts ? (
        <Text style={styles.usedSub}>Trip cancelled, code given back</Text>
      ) : null}
    </View>
    <Text style={[styles.usedValue, !used.counts && styles.struck]}>
      {`−${formatMoney(used.discount)}`}
    </Text>
  </View>
);

export default function PromosPage({
  onBack,
  onUseCode,
}: {
  onBack: () => void;
  onUseCode: (code: string) => void;
}) {
  const promos = useProfileStore(state => state.promos);
  const fetchPromos = useProfileStore(state => state.fetchPromos);
  const timezone = useAppConfigStore(state => state.config.timezone);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchPromos();
  }, [fetchPromos]);

  const refresh = async () => {
    setRefreshing(true);
    await fetchPromos();
    setRefreshing(false);
  };

  const data = promos.data;

  return (
    <ProfilePage
      title="Promotions"
      eyebrow="Profile"
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {promos.error ? (
        <ErrorCard message={promos.error} onAction={() => fetchPromos()} />
      ) : null}

      {!data && promos.isLoading ? (
        <>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}

      {data ? (
        <>
          <SectionLabel>AVAILABLE</SectionLabel>
          {data.available.length === 0 ? (
            <Note>No codes for you right now.</Note>
          ) : (
            data.available.map(promo => (
              <PromoCard
                key={promo.code}
                promo={promo}
                timezone={timezone}
                onUse={() => onUseCode(promo.code)}
              />
            ))
          )}

          {data.used.length > 0 ? (
            <>
              <SectionLabel>USED</SectionLabel>
              <Group>
                {data.used.map((used, index) => (
                  <React.Fragment key={`${used.bookingId}-${used.code}`}>
                    {index > 0 ? <Divider /> : null}
                    <UsedRow used={used} timezone={timezone} />
                  </React.Fragment>
                ))}
              </Group>
            </>
          ) : null}
        </>
      ) : null}
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  skeleton: { height: 180, borderRadius: 20 },
  title: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  code: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 2,
    color: COLORS.brandDark,
    marginTop: 4,
  },
  offer: { fontSize: 15, fontWeight: '600', color: COLORS.ink, marginTop: 6 },
  term: { fontSize: 13, lineHeight: 19, color: COLORS.muted, marginTop: 4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  fact: { fontSize: 12.5, fontWeight: '600', color: COLORS.text },
  use: { marginTop: 14 },
  usedRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  usedMuted: { opacity: 0.55 },
  usedText: { flex: 1 },
  usedCode: { fontSize: 15.5, fontWeight: '600', color: COLORS.ink },
  usedSub: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  usedValue: { fontSize: 14.5, fontWeight: '700', color: COLORS.success },
  struck: { textDecorationLine: 'line-through', color: COLORS.muted },
});
