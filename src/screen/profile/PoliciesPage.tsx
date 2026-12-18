// Profile → Rates & policies (guide 14g): texts written by the office.
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppConfigStore } from '../../store';
import { COLORS, useBackHandler } from '../ui';
import { Divider, Group, Note, ProfilePage, profileStyles, Row } from './parts';

type Policy = 'rates' | 'cancellation' | 'privacy';

const TITLES: Record<Policy, string> = {
  rates: 'Rates',
  cancellation: 'Cancellation policy',
  privacy: 'Privacy policy',
};

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Office numbers in basis points shown as a percentage (no money maths). */
const percent = (bps: number) => `${bps / 100}%`;

/** Lines starting with "#" are headings; everything else is plain text. */
const PolicyText = ({ text }: { text: string | null | undefined }) => {
  if (!text || !text.trim()) {
    return <Note>The office has not added this yet.</Note>;
  }
  return (
    <View style={profileStyles.card}>
      {text.split(/\r?\n/).map((line, index) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('#')) {
          return (
            <Text key={index} style={styles.heading}>
              {trimmed.replace(/^#+\s*/, '')}
            </Text>
          );
        }
        return trimmed ? (
          <Text key={index} style={styles.paragraph}>
            {line}
          </Text>
        ) : (
          <View key={index} style={styles.gap} />
        );
      })}
    </View>
  );
};

export default function PoliciesPage({ onBack }: { onBack: () => void }) {
  const raw = useAppConfigStore(state => state.rawConfig);
  const [open, setOpen] = useState<Policy | null>(null);

  useBackHandler(open !== null, () => setOpen(null));

  if (open) {
    const text =
      open === 'rates'
        ? raw?.['policy.rates_text']
        : open === 'privacy'
        ? raw?.['policy.privacy_text']
        : raw?.['policy.terms_text'];

    const freeHours = raw?.['policy.free_cancel_hours'];
    const lateBps = raw?.['policy.late_cancel_bps'];
    const noShowBps = raw?.['policy.no_show_bps'];
    const summary =
      open === 'cancellation'
        ? [
            isNumber(freeHours)
              ? `Free to cancel until ${freeHours} ${
                  freeHours === 1 ? 'hour' : 'hours'
                } before pickup`
              : null,
            isNumber(lateBps)
              ? `Later: ${percent(lateBps)} of the price`
              : null,
            isNumber(noShowBps)
              ? `No-show: ${percent(noShowBps)} of the price`
              : null,
          ].filter((line): line is string => line !== null)
        : [];

    return (
      <ProfilePage
        title={TITLES[open]}
        eyebrow="Rates & policies"
        onBack={() => setOpen(null)}
      >
        {summary.length > 0 ? (
          <View style={[profileStyles.card, styles.summary]}>
            {summary.map(line => (
              <Text key={line} style={styles.summaryLine}>
                {`• ${line}`}
              </Text>
            ))}
          </View>
        ) : null}
        <PolicyText text={text} />
      </ProfilePage>
    );
  }

  return (
    <ProfilePage title="Rates & policies" eyebrow="Profile" onBack={onBack}>
      <Group>
        <Row title={TITLES.rates} onPress={() => setOpen('rates')} />
        <Divider />
        <Row
          title={TITLES.cancellation}
          onPress={() => setOpen('cancellation')}
        />
        <Divider />
        <Row title={TITLES.privacy} onPress={() => setOpen('privacy')} />
      </Group>
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 8,
    marginBottom: 4,
  },
  paragraph: { fontSize: 14.5, lineHeight: 21, color: COLORS.text },
  gap: { height: 10 },
  summary: {
    backgroundColor: COLORS.brandTint,
    borderColor: COLORS.brandBorder,
    gap: 4,
  },
  summaryLine: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
