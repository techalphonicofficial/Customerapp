/**
 * Profile (see /docs/customer, section 14): the top card from
 * GET /me/summary, then one row per page, sign out and delete account.
 * Each row opens its page on top of this one.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../api';
import { useAppConfigStore, useAuthStore, useProfileStore } from '../store';
import CompanyAccountPage from './corporate/CompanyAccountPage';
import HelpSupportPage from './profile/HelpSupportPage';
import NotificationPrefsPage from './profile/NotificationPrefsPage';
import {
  Divider,
  Group,
  ProfilePage,
  Row,
  SectionLabel,
} from './profile/parts';
import PersonalDetailsPage from './profile/PersonalDetailsPage';
import PoliciesPage from './profile/PoliciesPage';
import PromosPage from './profile/PromosPage';
import ReceiptsPage from './profile/ReceiptsPage';
import SavedPlacesPage from './profile/SavedPlacesPage';
import PaymentMethodsScreen from './PaymentMethodsScreen';
import { BottomSheet, Button, COLORS, PageTransition } from './ui';

type Page =
  | 'details'
  | 'places'
  | 'payment'
  | 'company'
  | 'notifications'
  | 'receipts'
  | 'promos'
  | 'policies'
  | 'help';

type ProfileScreenProps = {
  /** Without it, this is the Account tab (no back button, room for the tabs). */
  onBack?: () => void;
  /** "Chat with us": the help chat. */
  onOpenChat: () => void;
  /** Signed out: the sign-in screen. */
  onOpenLogin: () => void;
  /** A page or sheet opened on top: the tab bar hides meanwhile. */
  onCoveredChange?: (covered: boolean) => void;
  /** A receipt's "Open trip". */
  onOpenTrip: (bookingId: string) => void;
  /** A promo's "Use": start a booking with this code in the promo box. */
  onUsePromo: (code: string) => void;
  /** Signed out or account deleted. */
  onSignedOut: () => void;
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');

const ProfileScreen = ({
  onBack,
  onOpenChat,
  onOpenLogin,
  onCoveredChange,
  onOpenTrip,
  onUsePromo,
  onSignedOut,
}: ProfileScreenProps) => {
  const currency = useAppConfigStore(state => state.config.currency);
  const account = useAuthStore(state => state.account);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const isLoggingOut = useAuthStore(state => state.isLoggingOut);
  const logout = useAuthStore(state => state.logout);
  const summary = useProfileStore(state => state.summary);
  const fetchSummary = useProfileStore(state => state.fetchSummary);
  const deleteAccount = useProfileStore(state => state.deleteAccount);

  const [page, setPage] = useState<Page | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // The numbers change after every trip: load them each time Profile opens.
  useEffect(() => {
    if (isAuthenticated) {
      fetchSummary();
    }
  }, [fetchSummary, isAuthenticated]);

  const isCovered = page !== null || isDeleteOpen;
  useEffect(() => {
    onCoveredChange?.(isCovered);
  }, [isCovered, onCoveredChange]);

  // Signed out meanwhile: close what was open on top.
  useEffect(() => {
    if (!isAuthenticated) {
      setPage(current =>
        current === 'policies' || current === 'help' ? current : null,
      );
      setIsDeleteOpen(false);
    }
  }, [isAuthenticated]);

  const closePage = () => setPage(null);

  const handleSignOut = async () => {
    await logout();
    onSignedOut();
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError('');
    const result = await deleteAccount();
    setIsDeleting(false);
    if (result.ok) {
      setIsDeleteOpen(false);
      onSignedOut();
      return;
    }
    setDeleteError(
      result.code === 'has_upcoming_bookings'
        ? 'Cancel your upcoming trips first, then delete your account.'
        : result.message,
    );
  };

  const name = account?.name?.trim() || 'Valiant Member';
  const contact = [account?.phone, account?.email].filter(Boolean).join(' · ');

  return (
    <View style={styles.root}>
      <ProfilePage
        title={onBack ? 'Profile' : 'Account'}
        onBack={onBack}
        bottomSpace={onBack ? 24 : 112}
      >
        {!isAuthenticated ? (
          <View style={styles.topCard}>
            <Text style={styles.name}>Welcome</Text>
            <Text style={[styles.contact, styles.guestText]}>
              Sign in to see your trips, receipts, saved places and promotions.
            </Text>
            <Button fullWidth label="Sign in" onPress={onOpenLogin} />
          </View>
        ) : (
          <>
            <View style={styles.topCard}>
              <View style={styles.topRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {initialsOf(name) || 'VL'}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1}>
                    {name}
                  </Text>
                  {contact ? (
                    <Text style={styles.contact} numberOfLines={1}>
                      {contact}
                    </Text>
                  ) : null}
                </View>
              </View>
              {summary ? (
                <View style={styles.stats}>
                  <View style={styles.stat}>
                    <Text style={styles.statValue}>
                      {summary.completedTrips}
                    </Text>
                    <Text style={styles.statLabel}>
                      {summary.completedTrips === 1 ? 'Trip' : 'Trips'}
                    </Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}>
                    <Text style={styles.statValue}>
                      {formatMoney(summary.totalSaved)}
                    </Text>
                    <Text style={styles.statLabel}>You saved ({currency})</Text>
                  </View>
                </View>
              ) : null}
              {summary && summary.totalSaved > 0 ? (
                <Text style={styles.savedParts}>
                  Promo codes {formatMoney(summary.saved.promoCodes)} · Refunds{' '}
                  {formatMoney(summary.saved.refunds)}
                </Text>
              ) : null}
            </View>

            <SectionLabel>ACCOUNT</SectionLabel>
            <Group>
              <Row
                title="Personal details"
                subtitle="Name, email and mobile number"
                onPress={() => setPage('details')}
              />
              <Divider />
              <Row
                title="Saved places"
                subtitle="Home, Work and places you go often"
                onPress={() => setPage('places')}
              />
              <Divider />
              <Row
                title="Payment methods"
                subtitle="Default way to pay and saved cards"
                onPress={() => setPage('payment')}
              />
              <Divider />
              <Row
                title="Corporate account"
                subtitle="Your company and its invoice"
                onPress={() => setPage('company')}
              />
              <Divider />
              <Row
                title="Notifications"
                subtitle="App, email and text messages"
                onPress={() => setPage('notifications')}
              />
            </Group>

            <SectionLabel>TRIPS</SectionLabel>
            <Group>
              <Row
                title="Receipts & invoices"
                subtitle="Paid and finished trips"
                onPress={() => setPage('receipts')}
              />
              <Divider />
              <Row
                title="Promotions & coupons"
                subtitle="Codes you can use"
                onPress={() => setPage('promos')}
              />
            </Group>
          </>
        )}

        <SectionLabel>SUPPORT</SectionLabel>
        <Group>
          <Row
            title="Chat with us"
            subtitle="Get an answer right away"
            onPress={onOpenChat}
          />
          <Divider />
          <Row
            title="Rates & policies"
            subtitle="Rates, cancellation and privacy"
            onPress={() => setPage('policies')}
          />
          <Divider />
          <Row
            title="Help & support"
            subtitle="Call, email and questions"
            onPress={() => setPage('help')}
          />
        </Group>

        {isAuthenticated ? (
          <>
            <Button
              variant="secondary"
              fullWidth
              label="Sign out"
              loading={isLoggingOut}
              onPress={handleSignOut}
              style={styles.signOut}
            />
            <Button
              variant="text"
              tone="danger"
              size="sm"
              label="Delete my account"
              style={styles.delete}
              onPress={() => {
                setDeleteError('');
                setIsDeleteOpen(true);
              }}
            />
          </>
        ) : null}
      </ProfilePage>

      <PageTransition visible={page === 'details'} onBack={closePage}>
        <PersonalDetailsPage onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'places'} onBack={closePage}>
        <SavedPlacesPage onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'payment'} onBack={closePage}>
        <PaymentMethodsScreen onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'company'} onBack={closePage}>
        <CompanyAccountPage onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'notifications'} onBack={closePage}>
        <NotificationPrefsPage onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'receipts'} onBack={closePage}>
        <ReceiptsPage onBack={closePage} onOpenTrip={onOpenTrip} />
      </PageTransition>
      <PageTransition visible={page === 'promos'} onBack={closePage}>
        <PromosPage
          onBack={closePage}
          onUseCode={code => {
            closePage();
            onUsePromo(code);
          }}
        />
      </PageTransition>
      <PageTransition visible={page === 'policies'} onBack={closePage}>
        <PoliciesPage onBack={closePage} />
      </PageTransition>
      <PageTransition visible={page === 'help'} onBack={closePage}>
        <HelpSupportPage onBack={closePage} />
      </PageTransition>

      <BottomSheet
        scroll
        visible={isDeleteOpen}
        onBack={() => setIsDeleteOpen(false)}
      >
        <Text style={styles.sheetTitle}>Delete your account?</Text>
        <Text style={styles.sheetText}>
          Your name, email, phone and sign-in are removed and every device is
          signed out. Past trips stay with the office without your details. This
          cannot be undone.
        </Text>
        {deleteError ? (
          <Text style={styles.sheetError}>{deleteError}</Text>
        ) : null}
        <View style={styles.sheetActions}>
          <Button
            variant="danger"
            fullWidth
            label="Delete my account"
            loading={isDeleting}
            onPress={handleDelete}
          />
          <Button
            variant="secondary"
            fullWidth
            label="Keep my account"
            onPress={() => setIsDeleteOpen(false)}
          />
        </View>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  topCard: {
    backgroundColor: COLORS.brand,
    borderRadius: 22,
    padding: 18,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 19, fontWeight: '800', color: COLORS.brand },
  name: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  contact: { fontSize: 13, color: '#D9D4CA', marginTop: 2 },
  guestText: { marginTop: 6, marginBottom: 16, lineHeight: 19 },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.14)',
  },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 22, fontWeight: '800', color: COLORS.goldLight },
  statLabel: { fontSize: 12, color: '#D9D4CA', marginTop: 2 },
  statDivider: {
    width: 1,
    height: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  savedParts: {
    fontSize: 12,
    color: '#B9B3A8',
    textAlign: 'center',
    marginTop: 10,
  },
  signOut: { marginTop: 18 },
  delete: { alignSelf: 'center', marginTop: 4 },
  sheetTitle: { fontSize: 21, fontWeight: '700', color: COLORS.ink },
  sheetText: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.muted,
    marginTop: 6,
    marginBottom: 16,
  },
  sheetError: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.error,
    marginBottom: 12,
  },
  sheetActions: { gap: 12 },
});

export default ProfileScreen;
