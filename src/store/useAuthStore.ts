import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  apiClient,
  ApiError,
  ENDPOINTS,
  setAuthToken,
  setRefreshToken,
  setSessionHandlers,
} from '../api';
import {
  AccountProblem,
  ErrorDetails,
  getErrorDetails,
  getRateLimitMessage,
} from '../api/apiClient';
import {
  getGoogleIdToken,
  logGoogle,
  logGoogleError,
} from '../auth/googleSignIn';
import { zustandMmkvStorage } from '../storage';
import { useAppConfigStore } from './useAppConfigStore';
import { useSignInRequestStore } from './useSignInRequestStore';

export type OtpChannel = 'sms' | 'voice';

/** Phone or email sign-in, or adding a number to a signed-in account. */
export type OtpPurpose = 'phone' | 'email' | 'link_phone';

export type SendOtpRequest = {
  phone: string;
  channel: OtpChannel;
};

export type SendOtpResponse = {
  otpId: string;
  purpose: OtpPurpose;
  phone?: string;
  email?: string;
  channel?: OtpChannel;
  expiresInSeconds: number;
  resendInSeconds: number;
  codeLength: number;
  devCode?: string;
};

export type DeviceInfo = {
  platform: 'ios' | 'android';
  deviceName: string;
};

export type VerifyOtpRequest = {
  otpId: string;
  code: string;
  device: DeviceInfo;
};

export type LogoutRequest = {
  refreshToken: string;
};

export type AccountInfo = {
  id: string;
  type: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
  avatarUrl: string | null;
  signInMethods: string[];
  chauffeur: Record<string, unknown> | null;
  createdAt: string;
};

export type VerifyOtpResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  isNewAccount: boolean;
  account: AccountInfo;
  nextStep?: string;
};

type AccountView = { account: AccountInfo; nextStep: string };

const OTP_ENDPOINTS: Record<OtpPurpose, { send: string; verify: string }> = {
  phone: {
    send: ENDPOINTS.AUTH.SEND_OTP,
    verify: ENDPOINTS.AUTH.VERIFY_OTP,
  },
  email: {
    send: ENDPOINTS.AUTH.SEND_EMAIL_OTP,
    verify: ENDPOINTS.AUTH.VERIFY_EMAIL_OTP,
  },
  link_phone: {
    send: ENDPOINTS.ME.SEND_PHONE_CODE,
    verify: ENDPOINTS.ME.VERIFY_PHONE,
  },
};

type AuthStoreState = {
  otpSession: SendOtpResponse | null;
  accessToken: string | null;
  refreshToken: string | null;
  expiresIn: number | null;
  tokenExpiresAt: number | null;
  isNewAccount: boolean;
  account: AccountInfo | null;
  nextStep: string | null;
  isAuthenticated: boolean;
  isSendingOtp: boolean;
  isVerifyingOtp: boolean;
  isGoogleSigningIn: boolean;
  isLoggingOut: boolean;
  error: string | null;
  errorCode: string | null;
  /** error.details of the last failed call (attemptsLeft, retryAfterSeconds …). */
  errorDetails: ErrorDetails | null;
  /** 403 account_blocked: the "Account blocked" screen shows this. */
  blockedMessage: string | null;
  /** Why the session ended (e.g. wrong_app), shown on the sign-in screen. */
  notice: string | null;
  isSavingProfile: boolean;
  sendOtp: (
    target: string,
    purpose?: OtpPurpose,
    channel?: OtpChannel,
  ) => Promise<SendOtpResponse | null>;
  /** True when the code was right. */
  verifyOtp: (code: string) => Promise<boolean>;
  /** Google account picker, then POST /v1/customer/auth/google. */
  signInWithGoogle: () => Promise<boolean>;
  updateProfile: (profile: {
    name?: string;
    email?: string;
  }) => Promise<boolean>;
  /** Reloads the account, e.g. after the API answers account_not_ready. */
  loadAccount: () => Promise<void>;
  /** New access token, or null when the session could not be renewed. */
  refreshSession: () => Promise<string | null>;
  clearSession: () => void;
  logout: () => Promise<boolean>;
  clearOtpSession: () => void;
  clearError: () => void;
  clearBlocked: () => void;
  clearNotice: () => void;
};

const SIGNED_OUT = {
  otpSession: null,
  accessToken: null,
  refreshToken: null,
  expiresIn: null,
  tokenExpiresAt: null,
  isNewAccount: false,
  account: null,
  nextStep: null,
  isAuthenticated: false,
  isLoggingOut: false,
  error: null,
  errorCode: null,
  errorDetails: null,
};

const BLOCKED_MESSAGE =
  'Your account has been blocked. Please call the office for help.';
const WRONG_APP_MESSAGE = 'This account is not a customer account.';

/** Sign-in wording by error code (/docs/customer section 8). */
const messageFor = (err: unknown, fallback: string): string => {
  const rateLimit = getRateLimitMessage(err);
  if (rateLimit) {
    return rateLimit;
  }
  const message = err instanceof Error && err.message ? err.message : fallback;
  if (!(err instanceof ApiError)) {
    return message;
  }
  const details = getErrorDetails(err);
  switch (err.code) {
    case 'otp_invalid': {
      const left = details.attemptsLeft;
      return typeof left === 'number'
        ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`
        : 'Wrong code. Please try again.';
    }
    case 'otp_expired':
    case 'otp_used':
    case 'otp_too_many_attempts':
    case 'otp_not_found':
      return 'This code can no longer be used. Please ask for a new code.';
    case 'otp_cooldown': {
      const wait = details.retryAfterSeconds;
      return typeof wait === 'number'
        ? `Please wait ${Math.ceil(wait)} seconds before asking for a new code.`
        : 'Please wait a moment before asking for a new code.';
    }
    case 'method_disabled':
      return 'This sign-in option is switched off. Please use another way.';
    case 'voice_disabled':
      return 'Calls are switched off. Please use the code we sent by SMS.';
    case 'provider_not_configured':
    case 'sms_not_configured':
    case 'email_not_configured':
      return 'Not available right now, please use another way.';
    case 'phone_invalid':
      return 'Please enter a valid mobile number.';
    case 'social_token_invalid':
      return 'Sign-in failed, please try again.';
    case 'account_blocked':
      return BLOCKED_MESSAGE;
    case 'wrong_app':
      return WRONG_APP_MESSAGE;
    default:
      return message;
  }
};

const toErrorState = (err: unknown, fallback: string) => ({
  error: messageFor(err, fallback),
  errorCode: err instanceof ApiError ? err.code ?? null : null,
  errorDetails: err instanceof ApiError ? getErrorDetails(err) : null,
});

// A refresh token works only once, so parallel calls must share one refresh.
let pendingRefresh: Promise<string | null> | null = null;

const getDeviceInfo = (): DeviceInfo => {
  const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';
  const constants = Platform.constants as
    | { Brand?: string; Model?: string; systemName?: string }
    | undefined;

  if (platform === 'android') {
    const model = constants?.Model?.trim();
    const brand = constants?.Brand?.trim();
    const deviceName =
      brand && model
        ? model.toLowerCase().startsWith(brand.toLowerCase())
          ? model
          : `${brand} ${model}`
        : model || brand || 'Android Device';
    return { platform, deviceName };
  }

  return {
    platform,
    deviceName: constants?.systemName?.trim() || 'iPhone',
  };
};

export const useAuthStore = create<AuthStoreState>()(
  persist(
    (set, get) => {
      const applySession = (session: VerifyOtpResponse) => {
        setAuthToken(session.accessToken);
        setRefreshToken(session.refreshToken);
        set({
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresIn: session.expiresIn,
          tokenExpiresAt: Date.now() + session.expiresIn * 1000,
          isNewAccount: Boolean(session.isNewAccount),
          account: session.account,
          nextStep: session.nextStep ?? null,
          isAuthenticated: true,
          error: null,
          errorCode: null,
          errorDetails: null,
          blockedMessage: null,
          notice: null,
        });
      };

      const renewTokens = async (): Promise<string | null> => {
        const savedToken = get().refreshToken;
        if (!savedToken) {
          return null;
        }
        try {
          const response = await apiClient.post<VerifyOtpResponse>(
            ENDPOINTS.AUTH.REFRESH,
            { refreshToken: savedToken },
            { token: null },
          );
          if (get().refreshToken !== savedToken) {
            return null; // signed out while the refresh was running
          }
          applySession(response);
          return response.accessToken;
        } catch (err: unknown) {
          // Only a clear "no" ends the session. Offline keeps the user in.
          if (
            err instanceof ApiError &&
            (err.status === 401 || err.status === 403)
          ) {
            get().clearSession();
          }
          return null;
        }
      };

      return {
        otpSession: null,
        accessToken: null,
        refreshToken: null,
        expiresIn: null,
        tokenExpiresAt: null,
        isNewAccount: false,
        account: null,
        nextStep: null,
        isAuthenticated: false,
        isSendingOtp: false,
        isVerifyingOtp: false,
        isGoogleSigningIn: false,
        isLoggingOut: false,
        isSavingProfile: false,
        error: null,
        errorCode: null,
        errorDetails: null,
        blockedMessage: null,
        notice: null,

        sendOtp: async (target, purpose = 'phone', channel = 'sms') => {
          const value = target.trim();
          set({
            isSendingOtp: true,
            error: null,
            errorCode: null,
            errorDetails: null,
          });
          try {
            const response = await apiClient.post<
              Omit<SendOtpResponse, 'purpose'>
            >(
              OTP_ENDPOINTS[purpose].send,
              purpose === 'email'
                ? { email: value }
                : { phone: value, channel },
              purpose === 'link_phone' ? undefined : { token: null },
            );
            if (purpose === 'link_phone') {
              useSignInRequestStore.getState().setPhone(null);
            }
            const otpSession: SendOtpResponse = { ...response, purpose };
            set({ otpSession, isSendingOtp: false });
            return otpSession;
          } catch (err: unknown) {
            const code = err instanceof ApiError ? err.code : undefined;
            if (code === 'method_disabled') {
              // The office switched this way off: the button goes away.
              useAppConfigStore.getState().fetchAppConfig();
            }
            if (purpose === 'link_phone' && code === 'phone_in_use') {
              // "Sign out and continue with this phone number" fills it in.
              useSignInRequestStore.getState().setPhone(value);
            }
            set({
              isSendingOtp: false,
              ...toErrorState(
                err,
                'Failed to send the code. Please try again.',
              ),
            });
            return null;
          }
        },

        verifyOtp: async code => {
          const session = get().otpSession;
          if (!session) {
            return false;
          }
          const { otpId, purpose } = session;
          set({
            isVerifyingOtp: true,
            error: null,
            errorCode: null,
            errorDetails: null,
          });
          try {
            if (purpose === 'link_phone') {
              const view = await apiClient.post<AccountView>(
                OTP_ENDPOINTS.link_phone.verify,
                { otpId, code },
              );
              set({ ...view, otpSession: null, isVerifyingOtp: false });
              return true;
            }
            const payload: VerifyOtpRequest = {
              otpId,
              code,
              device: getDeviceInfo(),
            };
            const response = await apiClient.post<VerifyOtpResponse>(
              OTP_ENDPOINTS[purpose].verify,
              payload,
              { token: null },
            );
            applySession(response);
            set({ otpSession: null, isVerifyingOtp: false });
            return true;
          } catch (err: unknown) {
            if (err instanceof ApiError && err.code === 'method_disabled') {
              useAppConfigStore.getState().fetchAppConfig();
            }
            set({
              isVerifyingOtp: false,
              ...toErrorState(err, 'Verification failed. Please try again.'),
            });
            return false;
          }
        },

        signInWithGoogle: async () => {
          if (get().isGoogleSigningIn) {
            return false;
          }
          set({
            isGoogleSigningIn: true,
            error: null,
            errorCode: null,
            errorDetails: null,
          });
          try {
            const google = await getGoogleIdToken();
            if (google.type !== 'success') {
              if (google.type === 'error') {
                set({ error: google.message });
              }
              return false;
            }
            logGoogle('5. sending to backend', ENDPOINTS.AUTH.GOOGLE);
            const response = await apiClient.post<VerifyOtpResponse>(
              ENDPOINTS.AUTH.GOOGLE,
              { idToken: google.idToken, device: getDeviceInfo() },
              { token: null },
            );
            applySession(response);
            logGoogle('6. signed in', {
              isNewAccount: response.isNewAccount,
              nextStep: response.nextStep,
            });
            return true;
          } catch (err: unknown) {
            logGoogleError(
              'FAILED at backend',
              err instanceof ApiError
                ? {
                    status: err.status,
                    code: err.code,
                    message: err.message,
                    details: getErrorDetails(err),
                  }
                : String(err),
            );
            const state = toErrorState(
              err,
              'Google sign-in failed. Please try again.',
            );
            if (state.errorCode === 'provider_not_configured') {
              state.error =
                'Google sign-in is not set up on the server yet. Please use your phone or email.';
            }
            set(state);
            if (state.errorCode === 'method_disabled') {
              useAppConfigStore.getState().fetchAppConfig();
            }
            return false;
          } finally {
            set({ isGoogleSigningIn: false });
          }
        },

        updateProfile: async profile => {
          set({
            isSavingProfile: true,
            error: null,
            errorCode: null,
            errorDetails: null,
          });
          try {
            const view = await apiClient.patch<AccountView>(
              ENDPOINTS.ME.PROFILE,
              profile,
            );
            set({ ...view, isSavingProfile: false });
            return true;
          } catch (err: unknown) {
            set({
              isSavingProfile: false,
              ...toErrorState(err, 'Could not save your details.'),
            });
            return false;
          }
        },

        loadAccount: async () => {
          try {
            set(await apiClient.get<AccountView>(ENDPOINTS.ME.PROFILE));
          } catch {
            // Keep the saved account; the next request will show the problem.
          }
        },

        refreshSession: () => {
          pendingRefresh ??= renewTokens().finally(() => {
            pendingRefresh = null;
          });
          return pendingRefresh;
        },

        clearSession: () => {
          setAuthToken(null);
          setRefreshToken(null);
          set(SIGNED_OUT);
        },

        logout: async () => {
          const savedToken = get().refreshToken;
          set({ isLoggingOut: true });
          let apiSucceeded = true;
          try {
            if (savedToken) {
              const payload: LogoutRequest = { refreshToken: savedToken };
              await apiClient.post<void>(ENDPOINTS.AUTH.LOGOUT, payload, {
                token: null,
              });
            }
          } catch {
            apiSucceeded = false;
          }
          get().clearSession();
          return apiSucceeded;
        },

        clearOtpSession: () =>
          set({
            otpSession: null,
            error: null,
            errorCode: null,
            errorDetails: null,
          }),

        clearError: () =>
          set({ error: null, errorCode: null, errorDetails: null }),

        clearBlocked: () => set({ blockedMessage: null }),

        clearNotice: () => set({ notice: null }),
      };
    },
    {
      name: 'auth-session-storage',
      storage: createJSONStorage(() => zustandMmkvStorage),
      partialize: state => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        expiresIn: state.expiresIn,
        tokenExpiresAt: state.tokenExpiresAt,
        isNewAccount: state.isNewAccount,
        account: state.account,
        nextStep: state.nextStep,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => state => {
        if (state) {
          setAuthToken(state.accessToken);
          setRefreshToken(state.refreshToken);
        }
      },
    },
  ),
);

setSessionHandlers({
  refresh: () => useAuthStore.getState().refreshSession(),
  onSessionEnded: () => useAuthStore.getState().clearSession(),
  onAccountProblem: (code: AccountProblem, details: ErrorDetails) => {
    const auth = useAuthStore.getState();
    if (code === 'account_blocked') {
      // On refresh, sign-in or any call: no session, show the blocked screen.
      auth.clearSession();
      useAuthStore.setState({ blockedMessage: BLOCKED_MESSAGE });
      return;
    }
    if (code === 'wrong_app') {
      // A token from the chauffeur app: sign out and say why.
      auth.clearSession();
      useAuthStore.setState({ notice: WRONG_APP_MESSAGE });
      return;
    }
    // account_not_ready: open the missing sign-up step (App shows it).
    if (!auth.isAuthenticated) {
      return;
    }
    const nextStep = details.nextStep;
    if (typeof nextStep === 'string' && nextStep && nextStep !== 'ready') {
      useAuthStore.setState({ nextStep });
    } else {
      auth.loadAccount();
    }
  },
});
