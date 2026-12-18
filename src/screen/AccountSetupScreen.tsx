import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useAppConfigStore,
  useAuthStore,
  useSignInRequestStore,
} from '../store';
import { SoftHeader } from './motion';
import {
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  ErrorCard,
  StatusBarCover,
  useKeyboardSpace,
} from './ui';

const Field = ({ label, ...props }: TextInputProps & { label: string }) => (
  <View>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={styles.input}
      placeholderTextColor={COLORS.placeholder}
      accessibilityLabel={label}
      {...props}
    />
  </View>
);

/** The sign-up step the API asks for: verify_phone or complete_profile. */
const AccountSetupScreen = () => {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const config = useAppConfigStore(state => state.config);
  const nextStep = useAuthStore(state => state.nextStep);
  const account = useAuthStore(state => state.account);
  const otpSession = useAuthStore(state => state.otpSession);
  const isSendingOtp = useAuthStore(state => state.isSendingOtp);
  const isVerifyingOtp = useAuthStore(state => state.isVerifyingOtp);
  const isSavingProfile = useAuthStore(state => state.isSavingProfile);
  const apiError = useAuthStore(state => state.error);
  const apiErrorCode = useAuthStore(state => state.errorCode);
  const sendOtp = useAuthStore(state => state.sendOtp);
  const verifyOtp = useAuthStore(state => state.verifyOtp);
  const updateProfile = useAuthStore(state => state.updateProfile);
  const clearOtpSession = useAuthStore(state => state.clearOtpSession);
  const logout = useAuthStore(state => state.logout);

  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [phone, setPhone] = useState('+1 ');
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState('');
  const [resendIn, setResendIn] = useState(0);

  const isPhoneStep = nextStep === 'verify_phone';
  const codeSession =
    isPhoneStep && otpSession?.purpose === 'link_phone' ? otpSession : null;
  const otpId = codeSession?.otpId;
  const resendInSeconds = codeSession?.resendInSeconds ?? 0;

  useEffect(() => {
    if (!otpId) {
      return;
    }
    setCode('');
    setResendIn(resendInSeconds);
    const timer = setInterval(
      () => setResendIn(seconds => Math.max(0, seconds - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [otpId, resendInSeconds]);

  const handleSendCode = () => {
    if (phone.replace(/\D/g, '').length < 10) {
      setLocalError('Please enter a valid mobile number.');
      return;
    }
    setLocalError('');
    sendOtp(phone, 'link_phone');
  };

  const handleSaveProfile = () => {
    if (!name.trim()) {
      setLocalError('Please enter your name.');
      return;
    }
    const needsEmail = config.auth.customerRequireEmail || email.trim();
    if (needsEmail && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setLocalError('Please enter a valid email.');
      return;
    }
    setLocalError('');
    updateProfile({
      name: name.trim(),
      ...(email.trim() ? { email: email.trim() } : {}),
    });
  };

  const handleCode = (text: string) => {
    const digits = text.replace(/\D/g, '');
    setCode(digits);
    if (codeSession && digits.length === codeSession.codeLength) {
      verifyOtp(digits);
    }
  };

  // 409 phone_in_use: the number has its own account (/docs/customer, 4).
  const phoneInUse =
    isPhoneStep && !localError && apiErrorCode === 'phone_in_use';
  const error = phoneInUse
    ? 'This number already has its own account.'
    : localError || apiError;

  const handleUseOtherAccount = async () => {
    await logout();
    useSignInRequestStore.getState().request();
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <CenteredColumn>
          <EnterView
            key={`${nextStep}-${Boolean(codeSession)}`}
            fromX={36}
            style={styles.form}
          >
            <SoftHeader style={styles.hero}>
              <Text style={styles.title}>
                {!isPhoneStep
                  ? 'Tell us about you'
                  : codeSession
                  ? 'Enter the code'
                  : 'Add your mobile number'}
              </Text>
              <Text style={styles.subtitle}>
                {!isPhoneStep
                  ? 'Your chauffeur will use these details.'
                  : codeSession
                  ? `We sent a code to ${codeSession.phone ?? phone}.`
                  : 'Your chauffeur needs a number to reach you.'}
              </Text>
            </SoftHeader>

            {isPhoneStep && !codeSession ? (
              <Field
                label="Mobile number"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
              />
            ) : null}
            {codeSession ? (
              <Field
                label={`${codeSession.codeLength}-digit code`}
                value={code}
                onChangeText={handleCode}
                keyboardType="number-pad"
                maxLength={codeSession.codeLength}
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
              />
            ) : null}
            {codeSession?.devCode ? (
              <Text style={styles.testCode}>
                Test code: {codeSession.devCode}
              </Text>
            ) : null}
            {!isPhoneStep ? (
              <>
                <Field
                  label="Full name"
                  value={name}
                  onChangeText={setName}
                  autoComplete="name"
                  maxLength={120}
                />
                <Field
                  label={
                    config.auth.customerRequireEmail
                      ? 'Email'
                      : 'Email (optional)'
                  }
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  maxLength={190}
                />
              </>
            ) : null}

            {error ? <ErrorCard message={error} /> : null}
            {phoneInUse ? (
              <Button
                fullWidth
                label="Sign out and continue with this phone number"
                onPress={handleUseOtherAccount}
              />
            ) : null}

            {!isPhoneStep ? (
              <Button
                fullWidth
                style={styles.mainAction}
                label="Continue"
                loading={isSavingProfile}
                onPress={handleSaveProfile}
              />
            ) : codeSession ? (
              <>
                <Button
                  fullWidth
                  style={styles.mainAction}
                  label="Verify"
                  loading={isVerifyingOtp}
                  disabled={code.length < codeSession.codeLength}
                  onPress={() => verifyOtp(code)}
                />
                <Button
                  variant="text"
                  style={styles.link}
                  label={
                    resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'
                  }
                  onPress={handleSendCode}
                  disabled={resendIn > 0 || isSendingOtp}
                />
                <Button
                  variant="text"
                  style={styles.link}
                  label="Change number"
                  onPress={clearOtpSession}
                />
              </>
            ) : (
              <Button
                fullWidth
                style={styles.mainAction}
                label="Send code"
                loading={isSendingOtp}
                onPress={handleSendCode}
              />
            )}
            <Button
              variant="text"
              style={styles.link}
              label="Sign out"
              onPress={logout}
            />
          </EnterView>
        </CenteredColumn>
      </ScrollView>
      <StatusBarCover />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  content: { paddingHorizontal: 22 },
  form: { gap: 16 },
  hero: { marginHorizontal: -22, paddingHorizontal: 22, gap: 8 },
  title: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', marginTop: 28 },
  subtitle: { fontSize: 15, lineHeight: 21, color: '#D9D6CF' },
  testCode: { fontSize: 14, color: COLORS.muted },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 6,
  },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DDE1EA',
    backgroundColor: COLORS.card,
    paddingHorizontal: 16,
    fontSize: 16,
    color: COLORS.ink,
  },
  // 24 between the form and its main button (16 gap + 8).
  mainAction: { marginTop: 8 },
  link: { alignSelf: 'center' },
});

export default AccountSetupScreen;
