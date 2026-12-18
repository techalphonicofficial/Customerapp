import { create } from 'zustand';
import {
  API_BASE_URL,
  apiClient,
  ApiError,
  ENDPOINTS,
  resolveMediaUrl,
} from '../api';
import { zustandMmkvStorage } from '../storage';

export type PaymentMethod = 'cash' | 'card';

export type CardChargeTiming = 'at_booking' | 'before_pickup' | 'after_trip';

export type AppConfigRawData = {
  'general.business_name'?: string;
  'general.support_phone'?: string;
  'general.support_email'?: string;
  'general.timezone'?: string;
  'general.currency'?: string;
  'general.default_country'?: string;
  'branding.logo'?: string | null;
  'branding.app_home_image'?: string | null;
  'branding.app_welcome_video'?: string | null;
  'booking.max_advance_days'?: number;
  'booking.min_notice_minutes'?: number;
  'pricing.hourly_minimum_hours'?: number;
  'pricing.child_seat_fee'?: number;
  'pricing.max_child_seats'?: number;
  'pricing.meet_greet_fee'?: number;
  'pricing.gratuity_options'?: number[];
  'pricing.gratuity_default_bps'?: number;
  'policy.terms_text'?: string;
  /** Profile → Rates & policies (texts written by the office). */
  'policy.rates_text'?: string | null;
  'policy.privacy_text'?: string | null;
  'policy.free_cancel_hours'?: number;
  'policy.late_cancel_bps'?: number;
  'policy.no_show_bps'?: number;
  'payment.methods'?: PaymentMethod[];
  'payment.card_charge_timing'?: CardChargeTiming;
  'payment.charge_before_pickup_hours'?: number;
  'payment.card_extras'?: 'card' | 'cash';
  /** Shown under "Pay in car" on the booking screen. */
  'payment.in_car_text'?: string | null;
  'auth.customer_methods'?: string[];
  'auth.chauffeur_methods'?: string[];
  'auth.require_phone_verification'?: boolean;
  'auth.allow_guest_booking'?: boolean;
  'auth.customer_require_email'?: boolean;
  'auth.chauffeur_self_signup'?: boolean;
  'otp.length'?: number;
  'otp.resend_cooldown_seconds'?: number;
  'otp.voice_fallback_enabled'?: boolean;
};

export type AppConfigApiResponse = {
  data: AppConfigRawData;
};

export type AppConfig = {
  businessName: string;
  logo: string | null;
  /** Home screen photo from the office; null = the photo built into the app. */
  homeImage: string | null;
  /** Video before sign-in; null = show the home photo instead. */
  welcomeVideo: string | null;
  supportPhone: string;
  supportEmail: string;
  timezone: string;
  currency: string;
  defaultCountry: string;
  auth: {
    customerMethods: string[];
    chauffeurMethods: string[];
    requirePhoneVerification: boolean;
    allowGuestBooking: boolean;
    customerRequireEmail: boolean;
    chauffeurSelfSignup: boolean;
  };
  otp: {
    length: number;
    resendCooldownSeconds: number;
    voiceFallbackEnabled: boolean;
  };
  booking: {
    maxAdvanceDays: number;
    minNoticeMinutes: number;
    hourlyMinimumHours: number;
    childSeatFee: number;
    maxChildSeats: number;
    meetGreetFee: number;
    gratuityOptions: number[];
    gratuityDefaultBps: number;
    termsText: string;
    paymentMethods: PaymentMethod[];
    /** Only used for the info text under "Card". */
    cardChargeTiming: CardChargeTiming;
    chargeBeforePickupHours: number;
    cardExtras: 'card' | 'cash';
    /** Text under "Pay in car" (payment.in_car_text); '' = none. */
    inCarText: string;
  };
};

export const DEFAULT_APP_CONFIG: AppConfig = {
  businessName: 'Valiant Limo Toronto',
  logo: null,
  homeImage: null,
  welcomeVideo: null,
  supportPhone: '+1 437-833-5100',
  supportEmail: '',
  timezone: 'America/Toronto',
  currency: 'CAD',
  defaultCountry: 'CA',
  auth: {
    customerMethods: ['phone', 'email'],
    chauffeurMethods: ['google', 'phone'],
    requirePhoneVerification: true,
    allowGuestBooking: false,
    customerRequireEmail: true,
    chauffeurSelfSignup: true,
  },
  otp: {
    length: 6,
    resendCooldownSeconds: 60,
    voiceFallbackEnabled: false,
  },
  booking: {
    maxAdvanceDays: 180,
    minNoticeMinutes: 180,
    hourlyMinimumHours: 3,
    childSeatFee: 1500,
    maxChildSeats: 3,
    meetGreetFee: 6500,
    gratuityOptions: [15, 18, 20],
    gratuityDefaultBps: 1500,
    termsText: '',
    paymentMethods: ['cash'],
    cardChargeTiming: 'at_booking',
    chargeBeforePickupHours: 24,
    cardExtras: 'cash',
    inCarText: '',
  },
};

const mapRawAppConfig = (raw: AppConfigRawData): AppConfig => {
  const defaults = DEFAULT_APP_CONFIG.booking;

  return {
    businessName:
      raw['general.business_name']?.trim() || DEFAULT_APP_CONFIG.businessName,
    logo: resolveMediaUrl(raw['branding.logo']),
    homeImage: resolveMediaUrl(raw['branding.app_home_image']),
    welcomeVideo: resolveMediaUrl(raw['branding.app_welcome_video']),
    supportPhone:
      raw['general.support_phone'] ?? DEFAULT_APP_CONFIG.supportPhone,
    supportEmail:
      raw['general.support_email'] ?? DEFAULT_APP_CONFIG.supportEmail,
    timezone: raw['general.timezone'] || DEFAULT_APP_CONFIG.timezone,
    currency: raw['general.currency'] || DEFAULT_APP_CONFIG.currency,
    defaultCountry:
      raw['general.default_country'] || DEFAULT_APP_CONFIG.defaultCountry,
    auth: {
      customerMethods:
        raw['auth.customer_methods'] ?? DEFAULT_APP_CONFIG.auth.customerMethods,
      chauffeurMethods:
        raw['auth.chauffeur_methods'] ??
        DEFAULT_APP_CONFIG.auth.chauffeurMethods,
      requirePhoneVerification:
        raw['auth.require_phone_verification'] ??
        DEFAULT_APP_CONFIG.auth.requirePhoneVerification,
      allowGuestBooking:
        raw['auth.allow_guest_booking'] ??
        DEFAULT_APP_CONFIG.auth.allowGuestBooking,
      customerRequireEmail:
        raw['auth.customer_require_email'] ??
        DEFAULT_APP_CONFIG.auth.customerRequireEmail,
      chauffeurSelfSignup:
        raw['auth.chauffeur_self_signup'] ??
        DEFAULT_APP_CONFIG.auth.chauffeurSelfSignup,
    },
    otp: {
      length: raw['otp.length'] ?? DEFAULT_APP_CONFIG.otp.length,
      resendCooldownSeconds:
        raw['otp.resend_cooldown_seconds'] ??
        DEFAULT_APP_CONFIG.otp.resendCooldownSeconds,
      voiceFallbackEnabled:
        raw['otp.voice_fallback_enabled'] ??
        DEFAULT_APP_CONFIG.otp.voiceFallbackEnabled,
    },
    booking: {
      maxAdvanceDays:
        raw['booking.max_advance_days'] ?? defaults.maxAdvanceDays,
      minNoticeMinutes:
        raw['booking.min_notice_minutes'] ?? defaults.minNoticeMinutes,
      hourlyMinimumHours:
        raw['pricing.hourly_minimum_hours'] ?? defaults.hourlyMinimumHours,
      childSeatFee: raw['pricing.child_seat_fee'] ?? defaults.childSeatFee,
      maxChildSeats: raw['pricing.max_child_seats'] ?? defaults.maxChildSeats,
      meetGreetFee: raw['pricing.meet_greet_fee'] ?? defaults.meetGreetFee,
      gratuityOptions:
        raw['pricing.gratuity_options'] ?? defaults.gratuityOptions,
      gratuityDefaultBps:
        raw['pricing.gratuity_default_bps'] ?? defaults.gratuityDefaultBps,
      termsText: raw['policy.terms_text'] ?? defaults.termsText,
      paymentMethods: raw['payment.methods'] ?? defaults.paymentMethods,
      cardChargeTiming:
        raw['payment.card_charge_timing'] ?? defaults.cardChargeTiming,
      chargeBeforePickupHours:
        raw['payment.charge_before_pickup_hours'] ??
        defaults.chargeBeforePickupHours,
      cardExtras: raw['payment.card_extras'] ?? defaults.cardExtras,
      inCarText: raw['payment.in_car_text'] ?? defaults.inCarText,
    },
  };
};

/** Last app-config answer, kept for offline use and a fast start. */
const CACHE_KEY = 'app-config-cache';

const readCachedConfig = (): AppConfigRawData | null => {
  try {
    const saved = zustandMmkvStorage.getItem(CACHE_KEY);
    if (typeof saved !== 'string' || !saved) {
      return null;
    }
    const parsed: unknown = JSON.parse(saved);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as AppConfigRawData)
      : null;
  } catch {
    return null;
  }
};

const writeCachedConfig = (raw: AppConfigRawData) => {
  try {
    zustandMmkvStorage.setItem(CACHE_KEY, JSON.stringify(raw));
  } catch {
    // Not saved: the next start uses the defaults until the API answers.
  }
};

const cachedRaw = readCachedConfig();

type AppConfigStoreState = {
  config: AppConfig;
  rawConfig: AppConfigRawData | null;
  isLoading: boolean;
  /** The API answered in this run (the cache alone does not count). */
  isLoaded: boolean;
  /** config comes from the saved copy of an earlier answer. */
  isFromCache: boolean;
  error: string | null;
  fetchAppConfig: () => Promise<AppConfig | null>;
  setLogo: (logo: string | null) => void;
  clearError: () => void;
};

export const useAppConfigStore = create<AppConfigStoreState>(set => ({
  // The saved answer first, then the built-in defaults.
  config: cachedRaw ? mapRawAppConfig(cachedRaw) : DEFAULT_APP_CONFIG,
  rawConfig: cachedRaw,
  isLoading: false,
  isLoaded: false,
  isFromCache: cachedRaw !== null,
  error: null,

  fetchAppConfig: async () => {
    set({ isLoading: true, error: null });
    try {
      if (__DEV__) {
        console.log(
          '[AppConfig] Fetching:',
          `${API_BASE_URL}${ENDPOINTS.PUBLIC.APP_CONFIG}`,
        );
      }
      const response = await apiClient.get<AppConfigApiResponse>(
        ENDPOINTS.PUBLIC.APP_CONFIG,
        { token: null },
      );
      const rawData = response?.data ?? {};
      const mappedConfig = mapRawAppConfig(rawData);

      if (__DEV__) {
        console.log('[AppConfig] Response:', rawData);
      }

      set({
        config: mappedConfig,
        rawConfig: rawData,
        isLoading: false,
        isLoaded: true,
        isFromCache: false,
        error: null,
      });
      writeCachedConfig(rawData);

      return mappedConfig;
    } catch (err: unknown) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load app configuration.';
      if (__DEV__) {
        console.warn('[AppConfig] Error:', message);
      }
      // Offline: keep showing the saved (or default) config.
      set({
        isLoading: false,
        error: message,
      });
      return null;
    }
  },

  setLogo: logo =>
    set(state => ({
      config: {
        ...state.config,
        logo: resolveMediaUrl(logo),
      },
    })),

  clearError: () => set({ error: null }),
}));
