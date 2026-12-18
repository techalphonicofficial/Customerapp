import React, { useEffect, useRef, useState } from 'react';
import { Animated, StatusBar, StyleSheet, View } from 'react-native';
import { useAppConfigStore } from '../store';
import { SOFT_LANDING, useLoop } from './motion';

const FALLBACK_LOGO = require('../assest/images/carlogo.webp');

type SplashScreenProps = {
  onFinish?: () => void;
};

const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  const logoUrl = useAppConfigStore(state => state.config.logo);
  const appear = useRef(new Animated.Value(0)).current;
  const slide = useLoop(1100, true);

  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 1200,
      easing: SOFT_LANDING,
      useNativeDriver: true,
    }).start();
  }, [appear]);

  const [useFallbackLogo, setUseFallbackLogo] = useState(false);

  useEffect(() => {
    setUseFallbackLogo(false);
  }, [logoUrl]);

  useEffect(() => {
    const timer = setTimeout(() => {
      onFinish?.();
    }, 5000);

    return () => clearTimeout(timer);
  }, [onFinish]);

  const logoSource =
    logoUrl && !useFallbackLogo ? { uri: logoUrl } : FALLBACK_LOGO;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <Animated.Image
        source={logoSource}
        style={[
          styles.logo,
          {
            opacity: appear,
            transform: [
              {
                scale: appear.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1],
                }),
              },
            ],
          },
        ]}
        resizeMode="contain"
        onError={() => setUseFallbackLogo(true)}
      />
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.runner,
            {
              transform: [
                {
                  translateX: slide.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 84],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  track: {
    width: 132,
    height: 3,
    borderRadius: 2,
    marginTop: 28,
    overflow: 'hidden',
    backgroundColor: '#F3E9D3',
  },
  runner: { width: 48, height: 3, borderRadius: 2, backgroundColor: '#1C1C21' },
  logo: {
    width: '65%',
    maxWidth: 300,
    aspectRatio: 1352 / 1163,
  },
});

export default SplashScreen;
