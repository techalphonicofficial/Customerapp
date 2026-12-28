import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  LayoutChangeEvent,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useAppConfigStore,
  useAuthStore,
  useSignInRequestStore,
} from '../store';
import { Pop, Segmented, Shake } from './motion';
import {
  BackIcon,
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  MAX_CONTENT_WIDTH,
  PressScale,
  useKeyboardSpace,
} from './ui';
import WelcomeBackdrop from './WelcomeBackdrop';

const FALLBACK_LOGO = require('../assest/images/carlogo.webp');

const COUNTRY_CODES = [
  { code: '+1', label: 'CA / US' },
  { code: '+91', label: 'IN' },
  { code: '+44', label: 'UK' },
];

type LoginScreenProps = {
  onLoginSuccess?: () => void;
  onBack?: () => void;
  onContinueAsGuest?: () => void;
};

const METHODS = [
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
] as const;

/** Codes after which the code can no longer be used: clear the boxes. */
const DEAD_CODE_ERRORS = [
  'otp_invalid',
  'otp_expired',
  'otp_used',
  'otp_too_many_attempts',
  'otp_not_found',
];

/** Splits a saved number (+E.164) into a known country code and the rest. */
const splitPhone = (phone: string, fallbackCode: string) => {
  const match = [...COUNTRY_CODES]
    .sort((a, b) => b.code.length - a.code.length)
    .find(item => phone.startsWith(item.code));
  return match
    ? { code: match.code, number: phone.slice(match.code.length).trim() }
    : { code: fallbackCode, number: phone };
};

const LoginScreen = ({
  onLoginSuccess,
  onBack,
  onContinueAsGuest,
}: LoginScreenProps) => {
  const insets = useSafeAreaInsets();
  const config = useAppConfigStore(state => state.config);
  const otpSession = useAuthStore(state => state.otpSession);
  const isSendingOtp = useAuthStore(state => state.isSendingOtp);
  const isVerifyingOtp = useAuthStore(state => state.isVerifyingOtp);
  const apiError = useAuthStore(state => state.error);
  const apiErrorCode = useAuthStore(state => state.errorCode);
  const apiErrorDetails = useAuthStore(state => state.errorDetails);
  const notice = useAuthStore(state => state.notice);
  const clearNotice = useAuthStore(state => state.clearNotice);
  const sendOtp = useAuthStore(state => state.sendOtp);
  const verifyOtp = useAuthStore(state => state.verifyOtp);
  const signInWithGoogle = useAuthStore(state => state.signInWithGoogle);
  const isGoogleSigningIn = useAuthStore(state => state.isGoogleSigningIn);
  const clearOtpSession = useAuthStore(state => state.clearOtpSession);
  const clearError = useAuthStore(state => state.clearError);

  // "Sign out and continue with this phone number": start with that number.
  const [initialPhone] = useState(() => {
    const saved = useSignInRequestStore.getState().phone;
    return saved
      ? splitPhone(saved, config.defaultCountry === 'IN' ? '+91' : '+1')
      : null;
  });
  const [countryCode, setCountryCode] = useState(
    initialPhone?.code ?? (config.defaultCountry === 'IN' ? '+91' : '+1'),
  );
  const [email, setEmail] = useState('');
  const [preferredMethod, setPreferredMethod] = useState<'phone' | 'email'>(
    'phone',
  );
  const [phoneNumber, setPhoneNumber] = useState(initialPhone?.number ?? '');
  // 400 voice_disabled: hide "Call me" for this sign-in.
  const [voiceOff, setVoiceOff] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [localError, setLocalError] = useState('');
  const [socialNotice, setSocialNotice] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [useFallbackLogo, setUseFallbackLogo] = useState(false);

  const [isInputFocused, setIsInputFocused] = useState(false);

  const otpInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  // Keep the main button above the keyboard: scroll it into view.
  const keyboard = useKeyboardSpace();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const layout = useRef({ viewport: 0, sheet: 0, form: 0, action: 0 });
  const keyboardOpen = useRef(false);
  keyboardOpen.current = keyboard > 0;
  const showMainAction = () => {
    const { viewport, sheet, form, action } = layout.current;
    if (!keyboardOpen.current || viewport <= 0) {
      return;
    }
    // + the sheet's top padding, + a little air under the button.
    const bottom = sheet + styles.sheet.paddingTop + form + action + 16;
    if (bottom > viewport) {
      scrollRef.current?.scrollTo({ y: bottom - viewport, animated: true });
    }
  };
  const onActionLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    layout.current.action = y + height;
    showMainAction();
  };

  // The number was filled in once; forget it so it is not used again.
  useEffect(() => {
    if (initialPhone) {
      useSignInRequestStore.getState().takePhone();
    }
  }, [initialPhone]);

  // React to sign-in errors by code (/docs/customer section 8).
  useEffect(() => {
    if (!apiErrorCode) {
      return;
    }
    if (apiErrorCode === 'otp_cooldown') {
      const wait = apiErrorDetails?.retryAfterSeconds;
      if (typeof wait === 'number' && wait > 0) {
        setResendTimer(Math.ceil(wait));
      }
    } else if (apiErrorCode === 'voice_disabled') {
      setVoiceOff(true);
    } else if (DEAD_CODE_ERRORS.includes(apiErrorCode)) {
      setOtpCode('');
    }
  }, [apiErrorCode, apiErrorDetails]);

  useEffect(() => {
    setUseFallbackLogo(false);
  }, [config.logo]);

  useEffect(() => {
    if (otpSession) {
      setResendTimer(
        otpSession.resendInSeconds || config.otp.resendCooldownSeconds || 60,
      );
      setOtpCode('');
      setLocalError('');
      setSocialNotice('');
    }
  }, [config.otp.resendCooldownSeconds, otpSession]);

  useEffect(() => {
    if (resendTimer <= 0) {
      return;
    }
    const interval = setInterval(() => {
      setResendTimer(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  const customerMethods = config.auth.customerMethods;
  const showPhoneAuth = customerMethods.includes('phone');
  const showEmailAuth = customerMethods.includes('email');
  const method =
    showEmailAuth && (preferredMethod === 'email' || !showPhoneAuth)
      ? 'email'
      : 'phone';
  const showGoogleAuth = customerMethods.includes('google');
  const showFacebookAuth = customerMethods.includes('facebook');
  const showSocialSection = showGoogleAuth || showFacebookAuth;

  const buildFullPhone = () => {
    const trimmed = phoneNumber.trim();
    if (trimmed.startsWith('+')) {
      return trimmed;
    }
    const cleanCode = countryCode.trim().startsWith('+')
      ? countryCode.trim()
      : `+${countryCode.trim()}`;
    return `${cleanCode} ${trimmed}`.trim();
  };

  const handleSendOtp = async () => {
    clearNotice();
    if (method === 'email') {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
        setLocalError('Please enter a valid email.');
        return;
      }
      setLocalError('');
      setSocialNotice('');
      clearError();
      Keyboard.dismiss();
      await sendOtp(email, 'email');
      return;
    }

    const digitsOnly = phoneNumber.replace(/\D/g, '');
    if (digitsOnly.length < 7) {
      setLocalError('Please enter a valid mobile number.');
      return;
    }

    setLocalError('');
    setSocialNotice('');
    clearError();
    Keyboard.dismiss();

    const fullPhone = buildFullPhone();
    await sendOtp(fullPhone, 'phone', 'sms');
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isSendingOtp) {
      return;
    }
    setLocalError('');
    if (otpSession?.purpose === 'email') {
      await sendOtp(otpSession.email ?? email, 'email');
      return;
    }
    await sendOtp(otpSession?.phone ?? buildFullPhone(), 'phone', 'sms');
  };

  // "Call me instead": the same number, the code read out on a call.
  const handleCallMe = async () => {
    if (resendTimer > 0 || isSendingOtp) {
      return;
    }
    setLocalError('');
    clearError();
    await sendOtp(otpSession?.phone ?? buildFullPhone(), 'phone', 'voice');
  };

  const handleVerifyOtp = async (code = otpCode) => {
    if (isVerifyingOtp) {
      return;
    }
    const requiredLength = otpSession?.codeLength || config.otp.length || 6;
    if (code.length < requiredLength) {
      setLocalError(`Please enter the ${requiredLength}-digit OTP code.`);
      return;
    }

    setLocalError('');
    clearError();
    Keyboard.dismiss();

    const result = await verifyOtp(code);
    if (result) {
      onLoginSuccess?.();
    }
  };

  const handleChangeNumber = () => {
    clearOtpSession();
    setOtpCode('');
    setLocalError('');
  };

  const handleGooglePress = async () => {
    setLocalError('');
    setSocialNotice('');
    clearError();
    Keyboard.dismiss();
    if (await signInWithGoogle()) {
      onLoginSuccess?.();
    }
  };

  const handleSocialPress = (provider: 'Google' | 'Facebook') => {
    setLocalError('');
    clearError();
    setSocialNotice(
      `${provider} sign-in is not available yet. Please use your phone or email.`,
    );
  };

  const handleCallSupport = () => {
    if (!config.supportPhone) {
      return;
    }
    const sanitized = config.supportPhone.replace(/[^+\d]/g, '');
    Linking.openURL(`tel:${sanitized}`).catch(() => {});
  };

  const activeError = localError || apiError || notice;
  const showCallMe =
    Boolean(otpSession) &&
    otpSession?.purpose === 'phone' &&
    config.otp.voiceFallbackEnabled &&
    !voiceOff;
  const codeLength = otpSession?.codeLength || config.otp.length || 6;
  const logoSource =
    config.logo && !useFallbackLogo ? { uri: config.logo } : FALLBACK_LOGO;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <View style={styles.photo}>
        {/* Welcome video from app-config, or the home photo when there is none. */}
        <WelcomeBackdrop />
        <View style={styles.shade} />
      </View>

      <View style={[styles.flex, { marginBottom: keyboard }]}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
          onLayout={event => {
            layout.current.viewport = event.nativeEvent.layout.height;
            showMainAction();
          }}
        >
          <View
            style={[styles.hero, { paddingTop: Math.max(insets.top, 16) + 14 }]}
            onLayout={event => {
              const { y, height } = event.nativeEvent.layout;
              layout.current.sheet = y + height;
            }}
          >
            {onBack ? (
              <TouchableOpacity
                style={styles.backButton}
                onPress={onBack}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <BackIcon color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={styles.backSpacer} />
            )}

            <EnterView fromY={-24} delay={80} style={styles.brandRow}>
              <View style={styles.logoBadge}>
                <Image
                  source={logoSource}
                  style={styles.logo}
                  resizeMode="contain"
                  onError={() => setUseFallbackLogo(true)}
                />
              </View>
              <Text style={styles.brand}>
                {config.businessName.toUpperCase()}
              </Text>
            </EnterView>

            <EnterView
              key={otpSession ? 'code' : 'welcome'}
              fromX={-32}
              delay={180}
            >
              <Text style={styles.heroTitle}>
                {otpSession ? 'Enter your code' : 'Welcome back'}
              </Text>
              <View style={styles.goldLine} />
              <Text style={styles.heroSubtitle}>
                {otpSession
                  ? otpSession.channel === 'voice'
                    ? `We are calling ${otpSession.phone} to read your code`
                    : `Code sent to ${otpSession.email ?? otpSession.phone}`
                  : 'Private luxury chauffeur service at your fingertips'}
              </Text>
            </EnterView>
          </View>

          <EnterView
            fromY={180}
            delay={120}
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 18) + 14 },
            ]}
          >
            <CenteredColumn>
              <View
                onLayout={event => {
                  layout.current.form = event.nativeEvent.layout.y;
                }}
              >
                {!otpSession ? (
                  <EnterView key="start" fromX={-28}>
                    {showPhoneAuth && showEmailAuth ? (
                      <Segmented
                        style={styles.methods}
                        items={METHODS}
                        value={method}
                        onChange={next => {
                          setPreferredMethod(next);
                          setLocalError('');
                          clearError();
                        }}
                      />
                    ) : null}

                    {showEmailAuth && method === 'email' ? (
                      <EnterView key="email" fromX={28}>
                        <Text style={styles.label}>Email</Text>
                        <View
                          style={[
                            styles.inputRow,
                            isInputFocused && styles.inputRowFocused,
                          ]}
                        >
                          <TextInput
                            style={styles.input}
                            placeholder="name@example.com"
                            placeholderTextColor={COLORS.placeholder}
                            value={email}
                            onChangeText={text => {
                              setEmail(text);
                              setLocalError('');
                              clearError();
                            }}
                            onFocus={() => setIsInputFocused(true)}
                            onBlur={() => setIsInputFocused(false)}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoComplete="email"
                            textContentType="emailAddress"
                            returnKeyType="done"
                            onSubmitEditing={handleSendOtp}
                            accessibilityLabel="Email"
                          />
                        </View>
                      </EnterView>
                    ) : null}

                    {showPhoneAuth && method === 'phone' ? (
                      <EnterView key="phone" fromX={-28}>
                        <Text style={styles.label}>Mobile number</Text>
                        <View
                          style={[
                            styles.inputRow,
                            isInputFocused && styles.inputRowFocused,
                          ]}
                        >
                          <TextInput
                            style={styles.codeInput}
                            value={countryCode}
                            onChangeText={setCountryCode}
                            keyboardType="phone-pad"
                            maxLength={5}
                            placeholder="+1"
                            placeholderTextColor={COLORS.placeholder}
                            accessibilityLabel="Country code"
                          />
                          <View style={styles.inputDivider} />
                          <TextInput
                            style={styles.input}
                            placeholder="416 555 1234"
                            placeholderTextColor={COLORS.placeholder}
                            value={phoneNumber}
                            onChangeText={text => {
                              setPhoneNumber(text);
                              if (localError) {
                                setLocalError('');
                              }
                              if (apiError) {
                                clearError();
                              }
                              if (socialNotice) {
                                setSocialNotice('');
                              }
                            }}
                            onFocus={() => setIsInputFocused(true)}
                            onBlur={() => setIsInputFocused(false)}
                            keyboardType="phone-pad"
                            autoComplete="tel"
                            textContentType="telephoneNumber"
                            returnKeyType="done"
                            onSubmitEditing={handleSendOtp}
                            accessibilityLabel="Mobile number"
                          />
                        </View>

                        <View style={styles.countries}>
                          {COUNTRY_CODES.map(item => {
                            const selected = countryCode === item.code;
                            return (
                              <PressScale
                                key={item.code}
                                style={[
                                  styles.country,
                                  selected && styles.countryActive,
                                ]}
                                onPress={() => setCountryCode(item.code)}
                                hitSlop={4}
                                accessibilityState={{ selected }}
                              >
                                <Text
                                  style={[
                                    styles.countryText,
                                    selected && styles.countryTextActive,
                                  ]}
                                >
                                  {item.code} {item.label}
                                </Text>
                              </PressScale>
                            );
                          })}
                        </View>
                      </EnterView>
                    ) : null}

                    {activeError ? (
                      <Shake message={activeError}>
                        <View
                          style={styles.error}
                          accessibilityLiveRegion="polite"
                        >
                          <Text style={styles.errorText}>{activeError}</Text>
                        </View>
                      </Shake>
                    ) : null}

                    {showPhoneAuth || showEmailAuth ? (
                      <View onLayout={onActionLayout}>
                        <Button
                          label="Send code"
                          fullWidth
                          loading={isSendingOtp}
                          onPress={handleSendOtp}
                        />
                      </View>
                    ) : null}

                    {showSocialSection ? (
                      <>
                        <View style={styles.dividerRow}>
                          <View style={styles.dividerLine} />
                          <Text style={styles.dividerText}>or</Text>
                          <View style={styles.dividerLine} />
                        </View>
                        <View style={styles.socials}>
                          {showGoogleAuth ? (
                            <Button
                              variant="secondary"
                              fullWidth
                              label="Continue with Google"
                              icon={
                                <Text
                                  style={[styles.socialMark, styles.google]}
                                  maxFontSizeMultiplier={1}
                                >
                                  G
                                </Text>
                              }
                              loading={isGoogleSigningIn}
                              onPress={handleGooglePress}
                            />
                          ) : null}
                          {showFacebookAuth ? (
                            <Button
                              variant="secondary"
                              fullWidth
                              label="Continue with Facebook"
                              icon={
                                <Text
                                  style={[styles.socialMark, styles.facebook]}
                                  maxFontSizeMultiplier={1}
                                >
                                  f
                                </Text>
                              }
                              onPress={() => handleSocialPress('Facebook')}
                            />
                          ) : null}
                        </View>
                        {socialNotice ? (
                          <EnterView fromY={-8}>
                            <Text style={styles.notice}>{socialNotice}</Text>
                          </EnterView>
                        ) : null}
                      </>
                    ) : null}
                  </EnterView>
                ) : (
                  <EnterView key="code" fromX={28}>
                    {otpSession.devCode ? (
                      <TouchableOpacity
                        style={styles.devCode}
                        onPress={() => {
                          setOtpCode(otpSession.devCode || '');
                          setLocalError('');
                        }}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.devCodeLabel}>TEST CODE</Text>
                        <Text style={styles.devCodeValue}>
                          {otpSession.devCode} (tap to fill)
                        </Text>
                      </TouchableOpacity>
                    ) : null}

                    <Text style={styles.label}>{codeLength}-digit code</Text>
                    <Shake message={activeError}>
                      <Pressable
                        style={styles.otpRow}
                        onPress={() => otpInputRef.current?.focus()}
                      >
                        {Array.from({ length: codeLength }).map((_, index) => {
                          const digit = otpCode[index] || '';
                          const isCurrent =
                            index === Math.min(otpCode.length, codeLength - 1);
                          return (
                            <Pop
                              key={index}
                              active={digit !== ''}
                              style={[
                                styles.otpBox,
                                digit ? styles.otpBoxFilled : null,
                                isCurrent && styles.otpBoxCurrent,
                              ]}
                            >
                              <Text style={styles.otpDigit}>{digit}</Text>
                            </Pop>
                          );
                        })}
                        <TextInput
                          ref={otpInputRef}
                          style={styles.hiddenInput}
                          value={otpCode}
                          onChangeText={text => {
                            const digits = text
                              .replace(/\D/g, '')
                              .slice(0, codeLength);
                            setOtpCode(digits);
                            if (digits.length === codeLength) {
                              handleVerifyOtp(digits);
                            }
                            if (localError) {
                              setLocalError('');
                            }
                            if (apiError) {
                              clearError();
                            }
                          }}
                          keyboardType="number-pad"
                          maxLength={codeLength}
                          textContentType="oneTimeCode"
                          autoComplete="sms-otp"
                          caretHidden
                          accessibilityLabel="Code"
                        />
                      </Pressable>
                    </Shake>

                    <View style={styles.otpMeta}>
                      <Text style={styles.otpMetaText}>
                        Expires in{' '}
                        {Math.floor(otpSession.expiresInSeconds / 60)} min
                      </Text>
                      <Button
                        variant="text"
                        size="sm"
                        style={styles.resend}
                        label={
                          resendTimer > 0
                            ? `Resend in ${resendTimer}s`
                            : 'Resend code'
                        }
                        onPress={handleResendOtp}
                        disabled={resendTimer > 0 || isSendingOtp}
                      />
                    </View>

                    {showCallMe ? (
                      <Button
                        variant="text"
                        size="sm"
                        style={styles.callMe}
                        label={`${
                          otpSession?.channel === 'voice'
                            ? 'Call me again'
                            : 'Call me instead'
                        }${resendTimer > 0 ? ` (in ${resendTimer}s)` : ''}`}
                        onPress={handleCallMe}
                        disabled={resendTimer > 0 || isSendingOtp}
                      />
                    ) : null}

                    {activeError ? (
                      <View
                        style={styles.error}
                        accessibilityLiveRegion="polite"
                      >
                        <Text style={styles.errorText}>{activeError}</Text>
                      </View>
                    ) : null}

                    <View onLayout={onActionLayout}>
                      <Button
                        label="Verify and continue"
                        fullWidth
                        loading={isVerifyingOtp}
                        disabled={otpCode.length < codeLength}
                        onPress={() => handleVerifyOtp()}
                      />
                    </View>
                    <Button
                      variant="text"
                      style={styles.textButton}
                      label={
                        otpSession.purpose === 'email'
                          ? 'Change email'
                          : 'Change mobile number'
                      }
                      onPress={handleChangeNumber}
                    />
                  </EnterView>
                )}
              </View>

              {onContinueAsGuest && config.auth.allowGuestBooking ? (
                <Button
                  variant="text"
                  style={styles.textButton}
                  label="Continue as guest"
                  onPress={onContinueAsGuest}
                />
              ) : null}

              <View style={styles.footer}>
                {config.supportPhone ? (
                  <Button
                    variant="text"
                    size="sm"
                    label={`Need help? Call ${config.supportPhone}`}
                    onPress={handleCallSupport}
                  />
                ) : null}
                <Text style={styles.terms}>
                  By continuing, you agree to {config.businessName}&apos;s Terms
                  of Service &amp; Privacy Policy.
                </Text>
              </View>
            </CenteredColumn>
          </EnterView>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#151518', overflow: 'hidden' },
  flex: { flex: 1 },
  photo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '58%',
    overflow: 'hidden',
  },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(180deg, rgba(10, 10, 11, 0.62) 0%, rgba(10, 10, 11, 0.16) 38%, rgba(10, 10, 11, 0.82) 100%)',
  },
  scrollContent: { flexGrow: 1 },
  hero: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 48,
    alignSelf: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 30,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  backSpacer: { height: 12 },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 28,
  },
  // A fixed size (about 80): the same on every phone, never a share of it.
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: 20,
    padding: 8,
    backgroundColor: '#FFFFFF',
  },
  logo: { width: '100%', height: '100%' },
  brand: {
    flexShrink: 1,
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 2,
    color: COLORS.goldLight,
  },
  heroTitle: {
    fontSize: 38,
    lineHeight: 44,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  goldLine: {
    width: 48,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.gold,
    marginTop: 10,
    marginBottom: 10,
  },
  heroSubtitle: {
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255, 255, 255, 0.86)',
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 22,
    paddingTop: 24,
  },
  methods: { marginBottom: 20 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 8,
    marginLeft: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: COLORS.fill,
    marginBottom: 14,
  },
  inputRowFocused: { borderColor: COLORS.brand, backgroundColor: COLORS.card },
  codeInput: {
    width: 48,
    height: '100%',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    color: COLORS.ink,
  },
  inputDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#D9DDE6',
    marginHorizontal: 12,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 17,
    fontWeight: '500',
    color: COLORS.ink,
  },
  countries: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  country: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    justifyContent: 'center',
  },
  countryActive: {
    backgroundColor: COLORS.brandTint,
    borderColor: COLORS.brand,
  },
  countryText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  countryTextActive: { color: COLORS.brandDark },
  error: {
    backgroundColor: COLORS.errorTint,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  errorText: { fontSize: 13.5, lineHeight: 19, color: COLORS.error },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.line },
  dividerText: { marginHorizontal: 14, fontSize: 13, color: COLORS.muted },
  socials: { gap: 12 },
  socialMark: { fontSize: 19, lineHeight: 20, fontWeight: '800' },
  google: { color: '#DB4437' },
  facebook: { color: '#1877F2' },
  notice: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    color: COLORS.muted,
    marginTop: 12,
  },
  devCode: {
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.brandTint,
    marginBottom: 16,
  },
  devCodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.brandDark,
    marginBottom: 2,
  },
  devCodeValue: { fontSize: 17, fontWeight: '700', color: COLORS.ink },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 14,
  },
  // About 48 wide; narrower only when the row would not fit.
  otpBox: {
    flexGrow: 1,
    flexBasis: 0,
    maxWidth: 48,
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: COLORS.fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpBoxFilled: { backgroundColor: COLORS.card, borderColor: COLORS.brandDark },
  otpBoxCurrent: { borderColor: COLORS.brand },
  otpDigit: { fontSize: 24, fontWeight: '700', color: COLORS.ink },
  hiddenInput: { ...StyleSheet.absoluteFill, opacity: 0.01 },
  otpMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  otpMetaText: { fontSize: 13.5, color: COLORS.muted },
  resend: { alignSelf: 'auto', marginRight: -12 },
  callMe: { alignSelf: 'center', marginBottom: 14 },
  textButton: { alignSelf: 'center', marginTop: 12 },
  footer: { alignItems: 'center', gap: 4, marginTop: 16 },
  terms: {
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: 'center',
    color: COLORS.muted,
  },
});

export default LoginScreen;
