import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppConfigStore } from '../store';
import { SoftHeader } from './motion';
import {
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  StatusBarCover,
} from './ui';

type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

const FAQS: FaqItem[] = [
  {
    id: 'airport',
    question: 'How does Toronto Pearson (YYZ) airport pickup work?',
    answer:
      'Your chauffeur tracks your flight in real time and includes 60 minutes of complimentary wait time for international arrivals and 45 minutes for domestic flights.',
  },
  {
    id: 'pricing',
    question: 'Are fares in CAD, and is HST included?',
    answer:
      'Fares are in Canadian Dollars (CAD). HST is added on top, and you see the full breakdown with every fee before you book.',
  },
  {
    id: 'cancellation',
    question: 'What is the cancellation & modification policy?',
    answer: '',
  },
  {
    id: 'intercity',
    question: 'Do you cover Niagara, Ottawa, and Montreal city-to-city rides?',
    answer:
      'Yes. We provide private luxury sedans and SUVs across the Greater Toronto Area, Niagara-on-the-Lake, Ottawa, and intercity corridors.',
  },
];

const HelpScreen = ({ onOpenChat }: { onOpenChat: () => void }) => {
  const insets = useSafeAreaInsets();
  const config = useAppConfigStore(state => state.config);
  const isLoading = useAppConfigStore(state => state.isLoading);
  const error = useAppConfigStore(state => state.error);
  const fetchAppConfig = useAppConfigStore(state => state.fetchAppConfig);

  const [expandedFaqId, setExpandedFaqId] = useState<string | null>('airport');

  const handleCallSupport = () => {
    if (!config.supportPhone) {
      return;
    }
    const sanitizedPhone = config.supportPhone.replace(/[^+\d]/g, '');
    Linking.openURL(`tel:${sanitizedPhone}`).catch(() => {});
  };

  const handleEmailSupport = () => {
    const email = config.supportEmail || 'concierge@valiantlimo.ca';
    Linking.openURL(`mailto:${email}`).catch(() => {});
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqId(prev => (prev === id ? null : id));
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(insets.bottom, 20) + 112,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <SoftHeader style={styles.hero}>
          <Text style={styles.eyebrow}>
            {config.businessName.toUpperCase()}
          </Text>
          <Text style={styles.pageTitle}>Help &amp; Concierge</Text>
          <Text style={styles.pageSubtitle}>
            24/7 dedicated Canadian dispatch &amp; VIP client support.
          </Text>
        </SoftHeader>

        <CenteredColumn>
          {isLoading ? (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color="#17171A" />
              <Text style={styles.statusText}>
                Syncing live support info...
              </Text>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>API Error: {error}</Text>
              <Button
                variant="danger"
                size="sm"
                label="Retry"
                onPress={() => fetchAppConfig()}
              />
            </View>
          ) : null}

          <EnterView
            fromY={50}
            style={[
              styles.conciergeCard,
              !isLoading && !error && styles.conciergeRaised,
            ]}
          >
            <Text style={styles.actionTag}>HELP CHAT</Text>
            <Text style={styles.conciergeTitle}>Get an answer right away</Text>
            <Text style={styles.conciergeDescription}>
              Ask about your next trip, prices, cancellation or airport pickup.
            </Text>
            <Button label="Start a chat" onPress={onOpenChat} />
          </EnterView>

          <EnterView fromY={50} delay={80} style={styles.conciergeCard}>
            <View style={styles.conciergeTopRow}>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveBadgeText}>24/7 DISPATCH ONLINE</Text>
              </View>
              <Text style={styles.responseEta}>Avg. reply &lt; 2 min</Text>
            </View>

            <Text style={styles.conciergeTitle}>
              Immediate Chauffeur Assistance
            </Text>
            <Text style={styles.conciergeDescription}>
              Need help with a Toronto Pearson (YYZ) pickup, flight delay, or
              custom itinerary? Speak directly with our Toronto desk.
            </Text>

            {config.supportPhone ? (
              <Button
                variant="secondary"
                size="sm"
                label={`Call Dispatch • ${config.supportPhone}`}
                onPress={handleCallSupport}
              />
            ) : null}
          </EnterView>

          <EnterView fromY={50} delay={160} style={styles.quickActionsRow}>
            {config.supportPhone ? (
              <TouchableOpacity
                style={styles.actionCard}
                onPress={handleCallSupport}
                activeOpacity={0.82}
              >
                <Text style={styles.actionTag}>PHONE</Text>
                <Text style={styles.actionTitle}>Direct Line</Text>
                <Text style={styles.actionValue} numberOfLines={1}>
                  {config.supportPhone}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.actionCard}
              onPress={handleEmailSupport}
              activeOpacity={0.82}
            >
              <Text style={styles.actionTag}>EMAIL</Text>
              <Text style={styles.actionTitle}>Concierge Desk</Text>
              <Text style={styles.actionValue} numberOfLines={1}>
                {config.supportEmail || 'concierge@valiantlimo.ca'}
              </Text>
            </TouchableOpacity>
          </EnterView>

          <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>

          <EnterView fromY={50} delay={240} style={styles.faqList}>
            {FAQS.map(item => {
              const isExpanded = expandedFaqId === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.faqCard}
                  onPress={() => toggleFaq(item.id)}
                  activeOpacity={0.85}
                >
                  <View style={styles.faqQuestionRow}>
                    <Text style={styles.faqQuestion}>{item.question}</Text>
                    <Text style={styles.faqToggleIcon}>
                      {isExpanded ? '−' : '+'}
                    </Text>
                  </View>
                  {isExpanded ? (
                    <EnterView fromY={-12}>
                      <Text style={styles.faqAnswer}>
                        {item.id === 'cancellation'
                          ? config.booking.termsText ||
                            'Please call us for our cancellation policy.'
                          : item.answer}
                      </Text>
                    </EnterView>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </EnterView>

          <View style={styles.regionCard}>
            <Text style={styles.regionLabel}>
              SERVICE REGION &amp; STANDARDS
            </Text>
            <Text style={styles.regionValue}>
              Greater Toronto Area, Canada ({config.defaultCountry})
            </Text>
            <Text style={styles.regionMeta}>
              Currency: {config.currency} • Timezone: {config.timezone}
            </Text>
          </View>
        </CenteredColumn>
      </ScrollView>
      <StatusBarCover />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FBFAF7',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.goldLight,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  hero: { marginHorizontal: -18, marginBottom: 18, paddingBottom: 56 },
  conciergeRaised: { marginTop: -58 },
  pageTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  pageSubtitle: {
    fontSize: 14.5,
    color: '#D9D6CF',
    marginBottom: 20,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  statusText: {
    fontSize: 13,
    color: '#555555',
  },
  errorBox: {
    width: '100%',
    backgroundColor: '#FFF2F2',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F5C2C2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#B71C1C',
  },

  conciergeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 7,
  },
  conciergeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 163, 74, 0.18)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22C55E',
  },
  liveBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#15803D',
    letterSpacing: 0.8,
  },
  responseEta: {
    fontSize: 12,
    color: '#636977',
    fontWeight: '500',
  },
  conciergeTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#17171A',
    marginBottom: 8,
  },
  conciergeDescription: {
    fontSize: 13.5,
    color: '#5E6472',
    lineHeight: 20,
    marginBottom: 18,
  },

  quickActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 26,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9E3D8',
  },
  actionTag: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.brandDark,
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#17171A',
    marginBottom: 4,
  },
  actionValue: {
    fontSize: 12.5,
    color: '#5E6472',
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#17171A',
    marginBottom: 14,
  },
  faqList: {
    gap: 10,
    marginBottom: 22,
  },
  faqCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9E3D8',
  },
  faqQuestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: '#17171A',
    lineHeight: 20,
  },
  faqToggleIcon: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.brandDark,
    lineHeight: 22,
  },
  faqAnswer: {
    marginTop: 10,
    fontSize: 13.5,
    color: '#5E6472',
    lineHeight: 20,
  },
  regionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E9E3D8',
  },
  regionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.brandDark,
    letterSpacing: 1.3,
    marginBottom: 6,
  },
  regionValue: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#17171A',
    marginBottom: 4,
  },
  regionMeta: {
    fontSize: 13,
    color: '#5E6472',
  },
});

export default HelpScreen;
