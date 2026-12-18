// Profile → Help & support (guide 14h): call, email and the office's FAQ.
import React, { useEffect, useState } from 'react';
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAppConfigStore, useProfileStore } from '../../store';
import { COLORS, ErrorCard, Skeleton } from '../ui';
import { Divider, Group, Note, ProfilePage, Row, SectionLabel } from './parts';

export default function HelpSupportPage({ onBack }: { onBack: () => void }) {
  const supportPhone = useAppConfigStore(state => state.config.supportPhone);
  const supportEmail = useAppConfigStore(state => state.config.supportEmail);
  const faqs = useProfileStore(state => state.faqs);
  const fetchFaqs = useProfileStore(state => state.fetchFaqs);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  // The office edits the questions: load them every time the page opens.
  useEffect(() => {
    fetchFaqs();
  }, [fetchFaqs]);

  const phone = supportPhone?.trim() ?? '';
  const dialable = phone.replace(/[^\d+]/g, '');
  const email = supportEmail?.trim() ?? '';

  const toggle = (id: string) =>
    setOpenIds(prev => ({ ...prev, [id]: !prev[id] }));

  return (
    <ProfilePage title="Help & support" eyebrow="Profile" onBack={onBack}>
      {dialable || email ? (
        <Group>
          {dialable ? (
            <Row
              title="Call us"
              subtitle={phone}
              onPress={() => {
                Linking.openURL(`tel:${dialable}`).catch(() => {});
              }}
            />
          ) : null}
          {dialable && email ? <Divider /> : null}
          {email ? (
            <Row
              title="Email us"
              subtitle={email}
              onPress={() => {
                Linking.openURL(`mailto:${email}`).catch(() => {});
              }}
            />
          ) : null}
        </Group>
      ) : null}

      <SectionLabel>QUESTIONS</SectionLabel>

      {faqs.isLoading && faqs.data.length === 0 ? (
        <>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}

      {faqs.error ? (
        <ErrorCard message={faqs.error} onAction={() => fetchFaqs()} />
      ) : null}

      {!faqs.isLoading && !faqs.error && faqs.data.length === 0 ? (
        <Note>No questions here yet. Call or email us and we will help.</Note>
      ) : null}

      {faqs.data.length > 0 ? (
        <Group>
          {faqs.data.map((faq, index) => {
            const open = Boolean(openIds[faq.id]);
            return (
              <React.Fragment key={faq.id}>
                {index > 0 ? <Divider /> : null}
                <TouchableOpacity
                  style={styles.question}
                  onPress={() => toggle(faq.id)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                >
                  <Text style={styles.questionText}>{faq.question}</Text>
                  <View style={[styles.chevron, open && styles.chevronOpen]} />
                </TouchableOpacity>
                {open ? <Text style={styles.answer}>{faq.answer}</Text> : null}
              </React.Fragment>
            );
          })}
        </Group>
      ) : null}
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  skeleton: { height: 56, borderRadius: 16 },
  question: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  questionText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
  },
  chevron: {
    width: 9,
    height: 9,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.placeholder,
    transform: [{ rotate: '45deg' }],
    marginRight: 4,
    marginTop: -4,
  },
  chevronOpen: { transform: [{ rotate: '225deg' }], marginTop: 4 },
  answer: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
});
