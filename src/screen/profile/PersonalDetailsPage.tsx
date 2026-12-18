// Profile → Personal details: name, email and the mobile number.
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import {
  useAppConfigStore,
  useAuthStore,
  useSignInRequestStore,
} from '../../store';
import { Button, ButtonRow, COLORS } from '../ui';
import {
  Divider,
  Group,
  Message,
  ProfilePage,
  profileStyles,
  Row,
  SectionLabel,
} from './parts';

const EMAIL = /^\S+@\S+\.\S+$/;

const Field = ({ label, ...props }: TextInputProps & { label: string }) => (
  <View>
    <Text style={profileStyles.label}>{label.toUpperCase()}</Text>
    <TextInput
      style={profileStyles.input}
      placeholderTextColor={COLORS.placeholder}
      accessibilityLabel={label}
      {...props}
    />
  </View>
);

/** Which form the shared auth error belongs to. */
type ErrorFor = 'details' | 'phone' | null;

const PersonalDetailsPage = ({ onBack }: { onBack: () => void }) => {
  const config = useAppConfigStore(state => state.config);
  const account = useAuthStore(state => state.account);
  const otpSession = useAuthStore(state => state.otpSession);
  const isSendingOtp = useAuthStore(state => state.isSendingOtp);
  const isVerifyingOtp = useAuthStore(state => state.isVerifyingOtp);
  const isSavingProfile = useAuthStore(state => state.isSavingProfile);
  const apiError = useAuthStore(state => state.error);
  const apiErrorCode = useAuthStore(state => state.errorCode);
  const updateProfile = useAuthStore(state => state.updateProfile);
  const sendOtp = useAuthStore(state => state.sendOtp);
  const verifyOtp = useAuthStore(state => state.verifyOtp);
  const clearOtpSession = useAuthStore(state => state.clearOtpSession);
  const clearError = useAuthStore(state => state.clearError);
  const logout = useAuthStore(state => state.logout);

  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [detailsError, setDetailsError] = useState('');
  const [detailsDone, setDetailsDone] = useState('');

  const [changing, setChanging] = useState(false);
  const [phone, setPhone] = useState('+1 ');
  const [code, setCode] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [phoneDone, setPhoneDone] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [errorFor, setErrorFor] = useState<ErrorFor>(null);

  const requireEmail = config.auth.customerRequireEmail;
  const codeSession =
    changing && otpSession?.purpose === 'link_phone' ? otpSession : null;
  const codeLength = codeSession?.codeLength || config.otp.length;
  const otpId = codeSession?.otpId;
  const resendInSeconds = codeSession?.resendInSeconds ?? 0;

  // Leave nothing behind for other screens.
  useEffect(
    () => () => {
      const auth = useAuthStore.getState();
      if (auth.otpSession?.purpose === 'link_phone') {
        auth.clearOtpSession();
      } else {
        auth.clearError();
      }
    },
    [],
  );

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

  /** Save name and email. */
  const handleSave = async () => {
    setDetailsDone('');
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setDetailsError('Please enter your name.');
      return;
    }
    if (requireEmail && !trimmedEmail) {
      setDetailsError('Please enter your email.');
      return;
    }
    if (trimmedEmail && !EMAIL.test(trimmedEmail)) {
      setDetailsError('Please enter a valid email.');
      return;
    }
    setDetailsError('');
    clearError();
    setErrorFor('details');
    const ok = await updateProfile({
      name: trimmedName,
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
    });
    if (ok) {
      setErrorFor(null);
      setDetailsDone('Saved');
    }
  };

  const startChange = () => {
    clearOtpSession();
    setErrorFor(null);
    setPhone('+1 ');
    setCode('');
    setPhoneError('');
    setPhoneDone('');
    setChanging(true);
  };

  const cancelChange = () => {
    clearOtpSession();
    setErrorFor(null);
    setPhoneError('');
    setChanging(false);
  };

  const handleSendCode = () => {
    if (phone.replace(/\D/g, '').length < 10) {
      setPhoneError('Please enter a valid mobile number.');
      return;
    }
    setPhoneError('');
    setErrorFor('phone');
    sendOtp(phone, 'link_phone');
  };

  const handleVerify = async (value: string) => {
    setErrorFor('phone');
    if (await verifyOtp(value)) {
      setErrorFor(null);
      setChanging(false);
      setPhoneDone('Your mobile number is saved.');
    }
  };

  const handleCode = (text: string) => {
    const digits = text.replace(/\D/g, '');
    setCode(digits);
    if (digits.length === codeLength && !isVerifyingOtp) {
      handleVerify(digits);
    }
  };

  const shownApiError = (form: ErrorFor) =>
    errorFor === form && apiError
      ? apiErrorCode === 'phone_in_use'
        ? 'This number belongs to another account.'
        : apiError
      : '';

  // 409 phone_in_use: the number has its own account (/docs/customer, 4).
  const phoneInUse =
    errorFor === 'phone' && !phoneError && apiErrorCode === 'phone_in_use';
  const handleUseOtherAccount = async () => {
    await logout();
    useSignInRequestStore.getState().request();
  };

  const detailsMessage = detailsError || shownApiError('details');
  const phoneMessage = phoneError || shownApiError('phone');

  return (
    <ProfilePage title="Personal details" eyebrow="Profile" onBack={onBack}>
      <SectionLabel>YOUR DETAILS</SectionLabel>
      <View style={profileStyles.card}>
        <Field
          label="Full name"
          value={name}
          onChangeText={text => {
            setName(text);
            setDetailsDone('');
          }}
          autoComplete="name"
          maxLength={120}
        />
        <Field
          label={requireEmail ? 'Email' : 'Email (optional)'}
          value={email}
          onChangeText={text => {
            setEmail(text);
            setDetailsDone('');
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          maxLength={190}
        />
        <Button
          fullWidth
          style={styles.formAction}
          label="Save"
          loading={isSavingProfile}
          onPress={handleSave}
        />
        <Message text={detailsMessage} tone="error" />
        {!detailsMessage ? <Message text={detailsDone} tone="success" /> : null}
      </View>

      <SectionLabel>MOBILE NUMBER</SectionLabel>
      <Group>
        <Row
          title={account?.phone ?? 'Not added'}
          subtitle={
            account?.phone
              ? 'Your chauffeur uses it to reach you.'
              : 'Your chauffeur needs a number to reach you.'
          }
          value={changing ? null : account?.phone ? 'Change' : 'Add'}
          onPress={changing ? undefined : startChange}
        />
        {changing ? (
          <>
            <Divider />
            <View style={styles.flow}>
              {codeSession ? (
                <>
                  <Text style={styles.hint}>
                    We sent a code to {codeSession.phone ?? phone}.
                  </Text>
                  <Field
                    label={`${codeLength}-digit code`}
                    value={code}
                    onChangeText={handleCode}
                    keyboardType="number-pad"
                    maxLength={codeLength}
                    autoComplete="sms-otp"
                    textContentType="oneTimeCode"
                    autoFocus
                  />
                  {codeSession.devCode ? (
                    <Text style={styles.hint}>
                      Test code: {codeSession.devCode}
                    </Text>
                  ) : null}
                  <ButtonRow style={styles.formAction}>
                    <Button
                      variant="secondary"
                      fullWidth
                      label="Cancel"
                      onPress={cancelChange}
                    />
                    <Button
                      fullWidth
                      label="Verify"
                      loading={isVerifyingOtp}
                      disabled={code.length < codeLength}
                      onPress={() => handleVerify(code)}
                    />
                  </ButtonRow>
                  <Button
                    variant="text"
                    style={styles.link}
                    label={
                      resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'
                    }
                    onPress={handleSendCode}
                    disabled={resendIn > 0 || isSendingOtp}
                  />
                </>
              ) : (
                <>
                  <Field
                    label="New mobile number"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    autoFocus
                  />
                  <ButtonRow style={styles.formAction}>
                    <Button
                      variant="secondary"
                      fullWidth
                      label="Cancel"
                      onPress={cancelChange}
                    />
                    <Button
                      fullWidth
                      label="Send code"
                      loading={isSendingOtp}
                      onPress={handleSendCode}
                    />
                  </ButtonRow>
                </>
              )}
              <Message text={phoneMessage} tone="error" />
              {phoneInUse ? (
                <Button
                  fullWidth
                  style={styles.formAction}
                  label="Sign out and continue with this phone number"
                  onPress={handleUseOtherAccount}
                />
              ) : null}
            </View>
          </>
        ) : null}
      </Group>
      {!changing ? <Message text={phoneDone} tone="success" /> : null}
    </ProfilePage>
  );
};

const styles = StyleSheet.create({
  flow: { padding: 16 },
  hint: { fontSize: 14, color: COLORS.muted, marginBottom: 12 },
  // Fields keep 14 under them: + 10 = 24 above the form's button.
  formAction: { marginTop: 10 },
  link: { alignSelf: 'center', marginTop: 4 },
});

export default PersonalDetailsPage;
