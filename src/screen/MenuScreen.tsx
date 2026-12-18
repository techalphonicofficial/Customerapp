import React from 'react';
import {
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppConfigStore, useAuthStore } from '../store';
import { SoftHeader } from './motion';
import {
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  StatusBarCover,
} from './ui';

type MenuTabTarget = 'Home' | 'Journeys' | 'Account';

type MenuScreenProps = {
  onClose: () => void;
  onSelectTab: (tab: MenuTabTarget) => void;
  onOpenFleet: () => void;
  onOpenLogin: () => void;
  onOpenPaymentMethods: () => void;
  onOpenProfile: () => void;
  onLogoutSuccess?: () => void;
};

const CloseIcon = () => (
  <View style={styles.closeIconBox}>
    <View style={[styles.closeLine, styles.closeLineLeft]} />
    <View style={[styles.closeLine, styles.closeLineRight]} />
  </View>
);

const ChevronRight = () => <View style={styles.chevronRight} />;

const MenuScreen = ({
  onClose,
  onSelectTab,
  onOpenFleet,
  onOpenLogin,
  onOpenPaymentMethods,
  onOpenProfile,
  onLogoutSuccess,
}: MenuScreenProps) => {
  const insets = useSafeAreaInsets();
  const config = useAppConfigStore(state => state.config);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const account = useAuthStore(state => state.account);
  const isLoggingOut = useAuthStore(state => state.isLoggingOut);
  const logout = useAuthStore(state => state.logout);

  const handleNavigateTab = (tab: MenuTabTarget) => {
    onSelectTab(tab);
    onClose();
  };

  const handleCallSupport = () => {
    if (!config.supportPhone) {
      return;
    }
    const sanitized = config.supportPhone.replace(/[^+\d]/g, '');
    Linking.openURL(`tel:${sanitized}`).catch(() => {});
  };

  const handleSignOut = async () => {
    await logout();
    onClose();
    onLogoutSuccess?.();
  };

  const displayName =
    account?.name?.trim() ||
    (isAuthenticated ? 'Valiant Member' : 'Guest Traveller');
  const displaySubtitle =
    account?.phone ||
    account?.email ||
    'Sign in to sync reservations & receipts';
  const avatarInitials = displayName
    .split(' ')
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(insets.bottom, 24) + 24,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <SoftHeader style={styles.hero}>
          <View style={styles.topBar}>
            <View>
              <Text style={styles.eyebrow}>
                {config.businessName.toUpperCase()}
              </Text>
              <Text style={styles.pageTitle}>Menu</Text>
            </View>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            >
              <CloseIcon />
            </TouchableOpacity>
          </View>

          <EnterView fromX={40} delay={140}>
            <View style={styles.profileRow}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{avatarInitials || 'VL'}</Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{displayName}</Text>
                <Text style={styles.profileSubtitle}>{displaySubtitle}</Text>
                {isAuthenticated && account?.phoneVerified ? (
                  <View style={styles.verifiedBadge}>
                    <View style={styles.verifiedDot} />
                    <Text style={styles.verifiedText}>Verified Account</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {!isAuthenticated ? (
              <Button
                fullWidth
                style={styles.signInButton}
                label="Sign in"
                onPress={onOpenLogin}
              />
            ) : null}
          </EnterView>
        </SoftHeader>

        <CenteredColumn>
          <EnterView fromY={40} delay={200}>
            <Text style={styles.sectionLabel}>NAVIGATION</Text>
            <View style={styles.menuGroup}>
              {isAuthenticated ? (
                <>
                  <TouchableOpacity
                    style={styles.menuRow}
                    onPress={onOpenProfile}
                    activeOpacity={0.75}
                  >
                    <View style={styles.menuRowTextGroup}>
                      <Text style={styles.menuRowTitle}>
                        Profile &amp; settings
                      </Text>
                      <Text style={styles.menuRowSubtitle}>
                        Details, places, receipts, promotions &amp; more
                      </Text>
                    </View>
                    <ChevronRight />
                  </TouchableOpacity>
                  <View style={styles.rowDivider} />
                </>
              ) : null}
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => handleNavigateTab('Home')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowTextGroup}>
                  <Text style={styles.menuRowTitle}>Book a Chauffeur</Text>
                  <Text style={styles.menuRowSubtitle}>
                    Airport transfers, hourly &amp; intercity rides
                  </Text>
                </View>
                <ChevronRight />
              </TouchableOpacity>

              <View style={styles.rowDivider} />

              <TouchableOpacity
                style={styles.menuRow}
                onPress={onOpenFleet}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowTextGroup}>
                  <Text style={styles.menuRowTitle}>Our Fleet</Text>
                  <Text style={styles.menuRowSubtitle}>
                    Sedans, SUVs, vans &amp; luxury cars
                  </Text>
                </View>
                <ChevronRight />
              </TouchableOpacity>

              <View style={styles.rowDivider} />

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => handleNavigateTab('Journeys')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowTextGroup}>
                  <Text style={styles.menuRowTitle}>My Journeys</Text>
                  <Text style={styles.menuRowSubtitle}>
                    Upcoming, completed &amp; cancelled rides
                  </Text>
                </View>
                <ChevronRight />
              </TouchableOpacity>

              {isAuthenticated &&
              config.booking.paymentMethods.includes('card') ? (
                <>
                  <View style={styles.rowDivider} />
                  <TouchableOpacity
                    style={styles.menuRow}
                    onPress={onOpenPaymentMethods}
                    activeOpacity={0.75}
                  >
                    <View style={styles.menuRowTextGroup}>
                      <Text style={styles.menuRowTitle}>Payment methods</Text>
                      <Text style={styles.menuRowSubtitle}>
                        Your saved cards
                      </Text>
                    </View>
                    <ChevronRight />
                  </TouchableOpacity>
                </>
              ) : null}

              <View style={styles.rowDivider} />

              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => handleNavigateTab('Account')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowTextGroup}>
                  <Text style={styles.menuRowTitle}>
                    Help &amp; 24/7 Concierge
                  </Text>
                  <Text style={styles.menuRowSubtitle}>
                    Toronto dispatch support &amp; FAQs
                  </Text>
                </View>
                <ChevronRight />
              </TouchableOpacity>
            </View>
          </EnterView>

          <EnterView fromY={40} delay={290}>
            <Text style={styles.sectionLabel}>PREFERENCES &amp; SUPPORT</Text>
            <View style={styles.menuGroup}>
              <View style={styles.menuRow}>
                <View style={styles.menuRowTextGroup}>
                  <Text style={styles.menuRowTitle}>Region &amp; Currency</Text>
                  <Text style={styles.menuRowSubtitle}>
                    {config.defaultCountry} • {config.currency} (
                    {config.timezone})
                  </Text>
                </View>
              </View>

              {config.supportPhone ? (
                <>
                  <View style={styles.rowDivider} />
                  <TouchableOpacity
                    style={styles.menuRow}
                    onPress={handleCallSupport}
                    activeOpacity={0.75}
                  >
                    <View style={styles.menuRowTextGroup}>
                      <Text style={styles.menuRowTitle}>Toronto Dispatch</Text>
                      <Text style={styles.menuRowSubtitle}>
                        {config.supportPhone}
                      </Text>
                    </View>
                    <ChevronRight />
                  </TouchableOpacity>
                </>
              ) : null}
            </View>
          </EnterView>

          {isAuthenticated ? (
            <Button
              variant="secondary"
              tone="danger"
              fullWidth
              style={styles.signOutButton}
              label="Sign Out"
              loading={isLoggingOut}
              onPress={handleSignOut}
            />
          ) : null}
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EDCD82',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  pageTitle: { fontSize: 30, fontWeight: '800', color: '#FFFFFF' },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeIconBox: {
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeLine: {
    position: 'absolute',
    width: 18,
    height: 2.2,
    borderRadius: 1.5,
    backgroundColor: '#17171A',
  },
  closeLineLeft: {
    transform: [{ rotate: '45deg' }],
  },
  closeLineRight: {
    transform: [{ rotate: '-45deg' }],
  },
  hero: { marginHorizontal: -18, marginBottom: 24, paddingBottom: 28 },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#C9A46A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#17171A',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  profileSubtitle: {
    fontSize: 13.5,
    color: '#D9D6CF',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 8,
    gap: 5,
  },
  verifiedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EDCD82',
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  signInButton: { marginTop: 18 },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#737987',
    letterSpacing: 1.3,
    marginBottom: 10,
    marginLeft: 4,
  },
  menuGroup: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E9E3D8',
    marginBottom: 22,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 12,
  },
  menuRowTextGroup: {
    flex: 1,
  },
  menuRowTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#17171A',
    marginBottom: 2,
  },
  menuRowSubtitle: {
    fontSize: 12.5,
    color: '#636977',
  },
  chevronRight: {
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#9AA0AC',
    transform: [{ rotate: '45deg' }],
  },
  rowDivider: {
    height: 1,
    backgroundColor: '#EFEAE0',
    marginHorizontal: 18,
  },
  signOutButton: { marginTop: 4, backgroundColor: COLORS.errorTint },
});

export default MenuScreen;
