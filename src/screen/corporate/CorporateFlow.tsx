/**
 * Corporate account enquiry (see /docs/customer, section 15). Opened by a
 * journey card with action "enquiry" or from Profile → Corporate account,
 * always signed in:
 *   GET /v1/customer/company
 *     company        → "You are part of {name}" (no form)
 *     enquiry open   → "We have your enquiry"
 *     nothing/closed → the form from GET /v1/public/company-enquiry-form:
 *       "Select an account type" → company details → contact details
 *       → POST /v1/customer/company-enquiries → "Thank you".
 * The office decides the choices and fields: nothing here is hardcoded.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CompanyKind,
  CompanyState,
  EnquiryField,
  EnquiryForm,
  EnquiryValues,
  useAppConfigStore,
  useAuthStore,
  useCompanyStore,
} from '../../store';
import {
  BottomSheet,
  Button,
  ButtonRow,
  CenteredColumn,
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PageHeader,
  PressScale,
  useBackHandler,
  useKeyboardSpace,
} from '../ui';
import {
  countryName,
  formatDay,
  isEnquiryOpen,
  roleLabel,
  StatusCard,
} from './parts';

type Step =
  | 'loading'
  | 'error'
  | 'company'
  | 'enquiry'
  | 'type'
  | 'form'
  | 'thanks';

type CorporateFlowProps = {
  /** The page is on screen: it handles the Android back button. */
  active: boolean;
  /** Back from the first screen, "Cancel registration". */
  onClose: () => void;
  /** "Done" on the last screen (defaults to onClose). */
  onDone?: () => void;
};

const KINDS: CompanyKind[] = ['business', 'agency'];

const isPicker = (field: EnquiryField) =>
  field.type === 'select' || field.type === 'country';

const optionLabel = (field: EnquiryField, value: string) =>
  field.type === 'country' ? countryName(value) : value;

/** Company details, then contact details (from the first contact… key). */
const splitPages = (fields: EnquiryField[]): EnquiryField[][] => {
  const split = fields.findIndex(field => field.key.startsWith('contact'));
  return split > 0 ? [fields.slice(0, split), fields.slice(split)] : [fields];
};

const ProgressBar = ({ value }: { value: number }) => {
  const [progress] = useState(() => new Animated.Value(value));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: value,
      duration: 320,
      useNativeDriver: false,
    }).start();
  }, [progress, value]);
  return (
    <View style={styles.progressTrack}>
      <Animated.View
        style={[
          styles.progressFill,
          {
            width: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            }),
          },
        ]}
      />
    </View>
  );
};

const FieldInput = ({
  field,
  value,
  missing,
  onChange,
  onOpenPicker,
}: {
  field: EnquiryField;
  value: string;
  missing: boolean;
  onChange: (text: string) => void;
  onOpenPicker: () => void;
}) => {
  const label = (
    <Text style={styles.fieldLabel}>
      {field.label}
      {field.required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );

  if (isPicker(field)) {
    return (
      <View style={styles.field}>
        {label}
        <TouchableOpacity
          style={[styles.underline, missing && styles.underlineMissing]}
          onPress={onOpenPicker}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={field.label}
        >
          <Text
            style={[styles.pickerText, !value && styles.placeholder]}
            numberOfLines={1}
          >
            {value ? optionLabel(field, value) : field.placeholder || 'Choose'}
          </Text>
          <View style={styles.chevronDown} />
        </TouchableOpacity>
      </View>
    );
  }

  const multiline = field.type === 'multiline';
  return (
    <View style={styles.field}>
      {label}
      <TextInput
        style={[
          multiline ? styles.textBox : styles.input,
          missing && (multiline ? styles.textBoxMissing : styles.inputMissing),
        ]}
        value={value}
        onChangeText={onChange}
        placeholder={field.placeholder}
        placeholderTextColor={COLORS.placeholder}
        accessibilityLabel={field.label}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        keyboardType={
          field.type === 'email'
            ? 'email-address'
            : field.type === 'phone'
            ? 'phone-pad'
            : field.type === 'url'
            ? 'url'
            : 'default'
        }
        autoCapitalize={
          field.type === 'email' || field.type === 'url' ? 'none' : 'sentences'
        }
        autoCorrect={field.type === 'text' || multiline}
        maxLength={multiline ? 1000 : 200}
      />
    </View>
  );
};

const CorporateFlow = ({ active, onClose, onDone }: CorporateFlowProps) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // The option list leaves room for the title and the sheet edges (landscape).
  const listMaxHeight = Math.max(
    160,
    Math.min(380, windowHeight - insets.top - insets.bottom - 140),
  );
  const keyboardSpace = useKeyboardSpace();
  const timezone = useAppConfigStore(state => state.config.timezone);
  const account = useAuthStore(state => state.account);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const companyState = useCompanyStore(state => state.data);
  const form = useCompanyStore(state => state.form);
  const fetchCompany = useCompanyStore(state => state.fetchCompany);
  const fetchForm = useCompanyStore(state => state.fetchForm);
  const sendEnquiry = useCompanyStore(state => state.sendEnquiry);

  const [step, setStep] = useState<Step>('loading');
  const [errorText, setErrorText] = useState('');
  const [kind, setKind] = useState<CompanyKind | null>(null);
  const [page, setPage] = useState(0);
  const [values, setValues] = useState<EnquiryValues>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [picker, setPicker] = useState<EnquiryField | null>(null);

  const loadForm = useCallback(async () => {
    setStep('loading');
    const loaded = await fetchForm();
    if (!loaded) {
      setErrorText(
        useCompanyStore.getState().formError ?? 'Could not load the form.',
      );
      setStep('error');
      return;
    }
    setStep('type');
  }, [fetchForm]);

  const route = useCallback(
    (data: CompanyState | null) => {
      if (data?.company) {
        setStep('company');
      } else if (isEnquiryOpen(data?.enquiry)) {
        setStep('enquiry');
      } else {
        loadForm();
      }
    },
    [loadForm],
  );

  const start = useCallback(async () => {
    setStep('loading');
    setErrorText('');
    const data = await fetchCompany();
    const { error } = useCompanyStore.getState();
    if (error) {
      setErrorText(error);
      setStep('error');
      return;
    }
    route(data);
  }, [fetchCompany, route]);

  useEffect(() => {
    if (isAuthenticated) {
      start();
    }
  }, [isAuthenticated, start]);

  const kindForm = kind && form ? form[kind] : null;
  const pages = useMemo(
    () => splitPages(kindForm?.fields ?? []),
    [kindForm?.fields],
  );
  const pageFields = pages[Math.min(page, pages.length - 1)] ?? [];

  const valueOf = (field: EnquiryField) => values[field.key] ?? '';
  const isFilled = (field: EnquiryField) => valueOf(field).trim() !== '';
  const canContinue = pageFields.every(
    field => !field.required || isFilled(field),
  );

  /** Starting values: the profile's contact details, the first country. */
  const initialValues = (
    fields: EnquiryField[],
    current: EnquiryValues,
  ): EnquiryValues => {
    const next: EnquiryValues = {};
    fields.forEach(field => {
      const kept = current[field.key];
      if (kept && (!isPicker(field) || field.options?.includes(kept))) {
        next[field.key] = kept;
        return;
      }
      if (field.key === 'contactName') {
        next[field.key] = account?.name ?? '';
      } else if (field.key === 'contactEmail') {
        next[field.key] = account?.email ?? '';
      } else if (field.key === 'contactPhone') {
        next[field.key] = account?.phone ?? '';
      } else if (field.type === 'country') {
        next[field.key] = field.options?.[0] ?? '';
      } else {
        next[field.key] = '';
      }
    });
    return next;
  };

  const chooseKind = () => {
    if (!kind || !form) {
      return;
    }
    setValues(current => initialValues(form[kind].fields, current));
    setMissing([]);
    setSendError('');
    setPage(0);
    setStep('form');
  };

  const setValue = (key: string, text: string) => {
    setValues(current => ({ ...current, [key]: text }));
    setMissing(current => current.filter(item => item !== key));
  };

  const send = async () => {
    if (!kind || !kindForm) {
      return;
    }
    setIsSending(true);
    setSendError('');
    const body: EnquiryValues = {};
    kindForm.fields.forEach(field => {
      body[field.key] = values[field.key] ?? null;
    });
    const result = await sendEnquiry(kind, body);
    setIsSending(false);
    if (result.ok) {
      setStep('thanks');
      return;
    }
    switch (result.code) {
      case 'fields_required': {
        const keys = result.fields ?? [];
        setMissing(keys);
        const first = pages.findIndex(fields =>
          fields.some(field => keys.includes(field.key)),
        );
        if (first >= 0) {
          setPage(first);
        }
        setSendError('Please fill in the marked fields.');
        return;
      }
      case 'choice_not_allowed': {
        // The office changed the choices meanwhile: load them again.
        const fresh: EnquiryForm | null = await fetchForm();
        if (fresh) {
          setValues(current => initialValues(fresh[kind].fields, current));
        }
        setPage(0);
        setSendError('Some choices have changed. Please check them again.');
        return;
      }
      case 'enquiry_open':
        await fetchCompany();
        setStep('enquiry');
        return;
      case 'already_in_company':
        await fetchCompany();
        setStep('company');
        return;
      default:
        setSendError(result.message);
    }
  };

  const handleContinue = () => {
    if (page < pages.length - 1) {
      setPage(page + 1);
      setSendError('');
      return;
    }
    send();
  };

  const handleBack = () => {
    if (step === 'form' && page > 0) {
      setPage(page - 1);
      return;
    }
    if (step === 'form') {
      setStep('type');
      return;
    }
    onClose();
  };

  useBackHandler(active && picker === null, handleBack);

  // Progress: account type, the form pages, then the thank you.
  const total = pages.length + 2;
  const progress =
    step === 'type'
      ? 1 / total
      : step === 'form'
      ? (page + 2) / total
      : step === 'loading' || step === 'error'
      ? 0
      : 1;

  const company = companyState?.company ?? null;
  const enquiry = companyState?.enquiry ?? null;
  const done = onDone ?? onClose;
  const footerSpace = {
    paddingBottom: Math.max(insets.bottom, 16),
    marginBottom: keyboardSpace,
  };

  const renderBody = () => {
    if (!isAuthenticated) {
      return <ErrorCard message="Please sign in to ask for an account." />;
    }
    switch (step) {
      case 'loading':
        return (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={COLORS.brandDark}
          />
        );
      case 'error':
        return (
          <ErrorCard
            message={errorText || 'Something went wrong.'}
            actionLabel="Try again"
            onAction={start}
          />
        );
      case 'company':
        return company ? (
          <StatusCard
            eyebrow="Corporate account"
            title={`You are part of ${company.name}`}
            lines={[roleLabel(company.role)]}
          />
        ) : null;
      case 'enquiry':
        return (
          <StatusCard
            eyebrow="Enquiry received"
            title="We have your enquiry. We will contact you by email."
            lines={[
              enquiry?.name,
              enquiry?.createdAt
                ? `Sent on ${formatDay(enquiry.createdAt, timezone)}`
                : null,
            ]}
          />
        );
      case 'thanks':
        return (
          <StatusCard
            eyebrow="Enquiry sent"
            title="Thank you. We will contact you by email within a few days."
            lines={[]}
          />
        );
      case 'type':
        return (
          <>
            <Text style={styles.title}>Select an account type</Text>
            {KINDS.filter(item => form?.[item]).map(item => {
              const selected = kind === item;
              return (
                <PressScale
                  key={item}
                  style={[styles.kindCard, selected && styles.kindSelected]}
                  onPress={() => setKind(item)}
                  accessibilityState={{ selected }}
                >
                  <View style={[styles.radio, selected && styles.radioOn]}>
                    {selected ? <View style={styles.radioDot} /> : null}
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.kindTitle}>{form?.[item].title}</Text>
                    {form?.[item].description ? (
                      <Text style={styles.kindText}>
                        {form[item].description}
                      </Text>
                    ) : null}
                  </View>
                </PressScale>
              );
            })}
          </>
        );
      case 'form':
        return (
          <>
            {page === 0 && kindForm?.intro ? (
              <Text style={styles.intro}>{kindForm.intro}</Text>
            ) : null}
            {pageFields.map(field => (
              <FieldInput
                key={field.key}
                field={field}
                value={valueOf(field)}
                missing={missing.includes(field.key)}
                onChange={text => setValue(field.key, text)}
                onOpenPicker={() => setPicker(field)}
              />
            ))}
            {sendError ? <ErrorCard message={sendError} /> : null}
          </>
        );
    }
  };

  const renderFooter = () => {
    if (step === 'type') {
      return (
        <Button
          fullWidth
          label="Continue"
          disabled={!kind}
          onPress={chooseKind}
        />
      );
    }
    if (step === 'form') {
      return (
        <ButtonRow>
          <Button
            variant="secondary"
            fullWidth
            style={styles.cancel}
            label="Cancel registration"
            onPress={onClose}
          />
          <Button
            fullWidth
            label="Continue"
            disabled={!canContinue}
            loading={isSending}
            onPress={handleContinue}
          />
        </ButtonRow>
      );
    }
    if (step === 'company' || step === 'enquiry' || step === 'thanks') {
      return <Button fullWidth label="Done" onPress={done} />;
    }
    return null;
  };

  const footer = renderFooter();

  return (
    <View style={styles.root}>
      <PageHeader title="Enquire now" onBack={handleBack} />
      <ProgressBar value={progress} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <EnterView key={`${step}-${page}`} fromX={24} style={styles.body}>
          {renderBody()}
        </EnterView>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, footerSpace]}>
          <CenteredColumn>{footer}</CenteredColumn>
        </View>
      ) : null}

      <BottomSheet visible={picker !== null} onBack={() => setPicker(null)}>
        {picker ? (
          <>
            <Text style={styles.sheetTitle}>{picker.label}</Text>
            <ScrollView style={{ maxHeight: listMaxHeight }}>
              {(picker.options ?? []).map(option => {
                const selected = values[picker.key] === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={styles.option}
                    onPress={() => {
                      setValue(picker.key, option);
                      setPicker(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        selected && styles.optionSelected,
                      ]}
                    >
                      {optionLabel(picker, option)}
                    </Text>
                    {selected ? <View style={styles.tick} /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        ) : null}
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  flex: { flex: 1 },
  progressTrack: {
    height: 3,
    backgroundColor: COLORS.line,
    marginHorizontal: 18,
    marginTop: 12,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: { height: 3, backgroundColor: COLORS.gold, borderRadius: 2 },
  // Wide screens: a centred column, 480 wide inside the padding.
  content: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 40,
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 32,
  },
  body: { gap: 14 },
  loader: { marginTop: 60 },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.ink,
    marginBottom: 4,
  },
  intro: { fontSize: 15, lineHeight: 22, color: COLORS.text, marginBottom: 6 },
  kindCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    backgroundColor: COLORS.card,
  },
  kindSelected: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.brandTint,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.placeholder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioOn: { borderColor: COLORS.brandDark },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.brandDark,
  },
  kindTitle: { fontSize: 16.5, fontWeight: '700', color: COLORS.ink },
  kindText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.muted,
    marginTop: 4,
  },
  field: { marginBottom: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  required: { color: COLORS.brandDark },
  input: {
    height: 46,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.line,
    fontSize: 16,
    color: COLORS.ink,
    paddingHorizontal: 0,
  },
  inputMissing: { borderBottomColor: COLORS.error },
  textBox: {
    minHeight: 110,
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    padding: 12,
    fontSize: 15.5,
    color: COLORS.ink,
  },
  textBoxMissing: { borderColor: COLORS.error },
  underline: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.line,
  },
  underlineMissing: { borderBottomColor: COLORS.error },
  pickerText: { flex: 1, fontSize: 16, color: COLORS.ink },
  placeholder: { color: COLORS.placeholder },
  chevronDown: {
    width: 9,
    height: 9,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.placeholder,
    transform: [{ rotate: '45deg' }],
    marginRight: 4,
    marginTop: -4,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.page,
  },
  // A long label in half the width: a little less side padding.
  cancel: { paddingHorizontal: 12 },
  sheetTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 8,
  },
  option: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
  },
  optionText: { flex: 1, fontSize: 16, color: COLORS.ink },
  optionSelected: { fontWeight: '700', color: COLORS.brandDark },
  tick: {
    width: 7,
    height: 13,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.2,
    borderColor: COLORS.brandDark,
    transform: [{ rotate: '45deg' }],
    marginRight: 6,
    marginTop: -3,
  },
});

export default CorporateFlow;
