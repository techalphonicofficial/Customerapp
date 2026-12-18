/**
 * @format
 */

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AccountSetupScreen from './src/screen/AccountSetupScreen';
import BlockedScreen from './src/screen/BlockedScreen';
import BottomTabScreen from './src/screen/BottomTabScreen';
import LoginScreen from './src/screen/LoginScreen';
import PushBanner from './src/screen/PushBanner';
import SplashScreen from './src/screen/SplashScreen';
import { startPush } from './src/notifications/push';
import { EnterView, NavigationBarCover, PageTransition } from './src/screen/ui';
import { useAppConfigStore, useAuthStore } from './src/store';

type AppStep = 'splash' | 'login' | 'home';

function App() {
  const [step, setStep] = useState<AppStep>('splash');
  const fetchAppConfig = useAppConfigStore(state => state.fetchAppConfig);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const nextStep = useAuthStore(state => state.nextStep);
  const blockedMessage = useAuthStore(state => state.blockedMessage);
  const notice = useAuthStore(state => state.notice);
  const needsSetup =
    isAuthenticated &&
    (nextStep === 'verify_phone' || nextStep === 'complete_profile');

  // Keeps the text while the blocked screen slides away.
  const [shownBlocked, setShownBlocked] = useState('');
  useEffect(() => {
    if (blockedMessage) {
      setShownBlocked(blockedMessage);
    }
  }, [blockedMessage]);

  useEffect(() => {
    fetchAppConfig();
    // Renews a saved session while the splash is showing.
    useAuthStore.getState().refreshSession();
  }, [fetchAppConfig]);

  // Listens for pushes; permission is asked only once signed in.
  useEffect(() => startPush(), []);

  // wrong_app ended the session: show the sign-in screen with the reason.
  useEffect(() => {
    if (notice && step === 'home') {
      setStep('login');
    }
  }, [notice, step]);

  const handleSplashFinish = useCallback(() => {
    setStep(useAuthStore.getState().isAuthenticated ? 'home' : 'login');
  }, []);

  const goHome = useCallback(() => setStep('home'), []);
  const goToLogin = useCallback(() => setStep('login'), []);

  const closeBlocked = useCallback(() => {
    useAuthStore.getState().clearBlocked();
    setStep(current => (current === 'splash' ? current : 'login'));
  }, []);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <EnterView key={step} style={styles.root}>
          {step === 'splash' ? (
            <SplashScreen onFinish={handleSplashFinish} />
          ) : step === 'login' ? (
            <LoginScreen onLoginSuccess={goHome} onContinueAsGuest={goHome} />
          ) : (
            <BottomTabScreen onLogoutSuccess={goToLogin} />
          )}
        </EnterView>
        <PageTransition visible={needsSetup && step === 'home'}>
          <AccountSetupScreen />
        </PageTransition>
        <PageTransition visible={Boolean(blockedMessage)} from="bottom">
          <BlockedScreen
            message={blockedMessage ?? shownBlocked}
            onClose={closeBlocked}
          />
        </PageTransition>
        <PushBanner />
        <NavigationBarCover />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
});

export default App;
