// Bits shared by the corporate enquiry flow and Profile → Corporate account.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MONTHS, toLocalTime } from '../../api';
import { CompanyEnquiry, CompanyRole } from '../../store';
import { COLORS } from '../ui';

export const roleLabel = (role: CompanyRole | string) =>
  role === 'admin' ? 'Company admin' : 'Member';

/** "Dec 16, 2026" in the business time zone. */
export const formatDay = (iso: string, timeZone: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const t = toLocalTime(date, timeZone);
  return `${MONTHS[t.month - 1]} ${t.day}, ${t.year}`;
};

/** new / contacted: the office still has to answer. */
export const isEnquiryOpen = (enquiry: CompanyEnquiry | null | undefined) =>
  enquiry?.status === 'new' || enquiry?.status === 'contacted';

/** Two-letter country codes the office may offer; unknown → the code. */
const COUNTRY_NAMES: Record<string, string> = {
  AE: 'United Arab Emirates',
  AR: 'Argentina',
  AT: 'Austria',
  AU: 'Australia',
  BE: 'Belgium',
  BR: 'Brazil',
  CA: 'Canada',
  CH: 'Switzerland',
  CL: 'Chile',
  CN: 'China',
  CO: 'Colombia',
  CZ: 'Czechia',
  DE: 'Germany',
  DK: 'Denmark',
  EG: 'Egypt',
  ES: 'Spain',
  FI: 'Finland',
  FR: 'France',
  GB: 'United Kingdom',
  GR: 'Greece',
  HK: 'Hong Kong',
  IE: 'Ireland',
  IL: 'Israel',
  IN: 'India',
  IT: 'Italy',
  JM: 'Jamaica',
  JP: 'Japan',
  KR: 'South Korea',
  MX: 'Mexico',
  MY: 'Malaysia',
  NG: 'Nigeria',
  NL: 'Netherlands',
  NO: 'Norway',
  NZ: 'New Zealand',
  PH: 'Philippines',
  PK: 'Pakistan',
  PL: 'Poland',
  PT: 'Portugal',
  QA: 'Qatar',
  SA: 'Saudi Arabia',
  SE: 'Sweden',
  SG: 'Singapore',
  TH: 'Thailand',
  TR: 'Turkey',
  TW: 'Taiwan',
  UA: 'Ukraine',
  UK: 'United Kingdom',
  US: 'United States',
  VN: 'Vietnam',
  ZA: 'South Africa',
};

export const countryName = (code: string) =>
  COUNTRY_NAMES[code.trim().toUpperCase()] ?? code;

/** Dark card with a gold line on top, used for "You are part of…" etc. */
export const StatusCard = ({
  eyebrow,
  title,
  lines,
}: {
  eyebrow: string;
  title: string;
  lines: (string | null | undefined | false)[];
}) => (
  <View style={styles.card}>
    <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
    <Text style={styles.title}>{title}</Text>
    {lines.filter(Boolean).map(line => (
      <Text key={line as string} style={styles.line}>
        {line}
      </Text>
    ))}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.brand,
    borderRadius: 22,
    padding: 20,
    borderTopWidth: 3,
    borderTopColor: COLORS.gold,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.goldLight,
    marginBottom: 6,
  },
  title: { fontSize: 21, fontWeight: '800', color: '#FFFFFF', lineHeight: 27 },
  line: { fontSize: 14, lineHeight: 20, color: '#D9D4CA', marginTop: 6 },
});
