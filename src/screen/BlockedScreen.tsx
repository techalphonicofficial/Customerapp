/**
 * "Account blocked" (403 account_blocked on refresh, sign-in or any call;
 * /docs/customer sections 2, 6 and 8). The session is already cleared; this
 * shows the office phone (general.support_phone) with a Call button.
 */
import React from 'react';
import { Linking, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppConfigStore } from '../store/useAppConfigStore';
import {
  Button,
  COLORS,
  EnterView,
  MAX_CONTENT_WIDTH,
  useBackHandler,
} from './ui';

type BlockedScreenProps = {
  message: string;
  onClose: () => void;
};

const BlockedScreen = ({ message, onClose }: BlockedScreenProps) => {
  const insets = useSafeAreaInsets();
  const supportPhone = useAppConfigStore(state => state.config.supportPhone);
  const businessName = useAppConfigStore(state => state.config.businessName);

  useBackHandler(true, onClose);

  const handleCall = () => {
    const number = supportPhone.replace(/[^+\d]/g, '');
    if (number) {
      Linking.openURL(`tel:${number}`).catch(() => {});
    }
  };

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 48,
          paddingBottom: Math.max(insets.bottom, 18) + 18,
        },
      ]}
    >
      <StatusBar barStyle="light-content" />
      <EnterView fromY={24} style={styles.body}>
        <View style={styles.badge}>
          <Text style={styles.badgeMark}>!</Text>
        </View>
        <Text style={styles.eyebrow}>{businessName.toUpperCase()}</Text>
        <Text style={styles.title}>Account blocked</Text>
        <View style={styles.goldLine} />
        <Text style={styles.message}>{message}</Text>
        {supportPhone ? (
          <Text style={styles.phone}>Office · {supportPhone}</Text>
        ) : null}
      </EnterView>
      <EnterView fromY={40} delay={120} style={styles.actions}>
        {supportPhone ? (
          <Button fullWidth label="Call the office" onPress={handleCall} />
        ) : null}
        <Button
          variant={supportPhone ? 'secondary' : 'primary'}
          fullWidth
          label="Back to sign in"
          onPress={onClose}
        />
      </EnterView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#151518',
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  body: {
    alignItems: 'flex-start',
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  badgeMark: { fontSize: 26, fontWeight: '800', color: COLORS.goldLight },
  eyebrow: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 2,
    color: COLORS.goldLight,
    marginBottom: 10,
  },
  title: {
    fontFamily: 'serif',
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  goldLine: {
    width: 48,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.gold,
    marginTop: 12,
    marginBottom: 16,
  },
  message: {
    fontSize: 15.5,
    lineHeight: 23,
    color: 'rgba(255, 255, 255, 0.86)',
  },
  phone: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.goldLight,
    marginTop: 18,
  },
  actions: {
    gap: 12,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  },
});

export default BlockedScreen;
