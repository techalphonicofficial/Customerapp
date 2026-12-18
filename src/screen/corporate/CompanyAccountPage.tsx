/**
 * Profile → Corporate account (see /docs/customer, section 15):
 * GET /v1/customer/company → the company, the customer's role and, for an
 * admin, the members. No company → the open enquiry, or "Ask for a
 * corporate account", which opens the enquiry form on top.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppConfigStore, useCompanyStore } from '../../store';
import {
  Divider,
  Group,
  ProfilePage,
  Row,
  SectionLabel,
} from '../profile/parts';
import { COLORS, ErrorCard, Button, PageTransition, Skeleton } from '../ui';
import CorporateFlow from './CorporateFlow';
import { formatDay, isEnquiryOpen, roleLabel, StatusCard } from './parts';

const CompanyAccountPage = ({ onBack }: { onBack: () => void }) => {
  const timezone = useAppConfigStore(state => state.config.timezone);
  const data = useCompanyStore(state => state.data);
  const isLoading = useCompanyStore(state => state.isLoading);
  const error = useCompanyStore(state => state.error);
  const fetchCompany = useCompanyStore(state => state.fetchCompany);
  const [showForm, setShowForm] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    fetchCompany();
  }, [fetchCompany]);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchCompany();
    setIsRefreshing(false);
  }, [fetchCompany]);

  const closeForm = useCallback(() => {
    setShowForm(false);
    fetchCompany();
  }, [fetchCompany]);

  const company = data?.company ?? null;
  const enquiry = data?.enquiry ?? null;

  const renderBody = () => {
    if (!data) {
      if (error && !isLoading) {
        return (
          <ErrorCard
            message={error}
            actionLabel="Try again"
            onAction={refresh}
          />
        );
      }
      return <Skeleton style={styles.skeleton} />;
    }
    if (company) {
      const members = company.members ?? [];
      return (
        <>
          <StatusCard
            eyebrow={company.kind === 'agency' ? 'Travel agency' : 'Business'}
            title={company.name}
            lines={[
              roleLabel(company.role),
              company.status === 'suspended'
                ? 'This company account is paused.'
                : null,
            ]}
          />
          {!company.canBookOnInvoice ? (
            <Text style={styles.note}>
              Company invoice is not available for you
            </Text>
          ) : null}
          {company.role === 'admin' && members.length > 0 ? (
            <>
              <SectionLabel>MEMBERS</SectionLabel>
              <Group>
                {members.map((member, index) => (
                  <React.Fragment key={`${member.name ?? ''}-${index}`}>
                    {index > 0 ? <Divider /> : null}
                    <Row
                      title={member.name?.trim() || 'No name yet'}
                      value={roleLabel(member.role)}
                    />
                  </React.Fragment>
                ))}
              </Group>
            </>
          ) : null}
        </>
      );
    }
    if (enquiry && isEnquiryOpen(enquiry)) {
      return (
        <StatusCard
          eyebrow="Enquiry received"
          title="We have your enquiry. We will contact you by email."
          lines={[
            enquiry.name,
            `Sent on ${formatDay(enquiry.createdAt, timezone)}`,
          ]}
        />
      );
    }
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>No corporate account yet</Text>
        <Text style={styles.emptyText}>
          Businesses and travel agencies can book trips on a monthly company
          invoice.
        </Text>
        <Button
          fullWidth
          label="Ask for a corporate account"
          onPress={() => setShowForm(true)}
        />
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <ProfilePage
        title="Corporate account"
        eyebrow="Profile"
        onBack={onBack}
        refreshing={isRefreshing}
        onRefresh={refresh}
      >
        {renderBody()}
      </ProfilePage>
      <PageTransition visible={showForm}>
        <CorporateFlow active={showForm} onClose={closeForm} />
      </PageTransition>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  skeleton: { height: 120, borderRadius: 22 },
  note: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
  },
  empty: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 18,
    gap: 10,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.ink },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.muted,
    marginBottom: 6,
  },
});

export default CompanyAccountPage;
