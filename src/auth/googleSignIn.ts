import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';

/**
 * Client ID of type "Web application" (client_type 3), from the same Google
 * Cloud project as the Android client of com.valiantlimo.customer. Google only
 * returns an idToken when this is set, and the backend must accept this same
 * ID as the token's audience. The Android client ID does not go here: Google
 * matches that one by package name + SHA-1.
 */
export const GOOGLE_WEB_CLIENT_ID =
  '905544711310-goger210gn2d727s2gl7fdvhggn9ejtl.apps.googleusercontent.com';

/**
 * iOS client ID, from the same Google Cloud project as the web client (the
 * same one as in GoogleService-Info.plist). Its reversed form is a URL scheme
 * in Info.plist: change both together.
 */
export const GOOGLE_IOS_CLIENT_ID =
  '905544711310-nfuacgl92fb25erfbaccdd8fnhp6o946.apps.googleusercontent.com';

export type GoogleResult =
  | { type: 'success'; idToken: string }
  | { type: 'cancelled' }
  | { type: 'error'; message: string };

/** Steps: development builds only. Never pass a token to this. */
export const logGoogle = (step: string, data?: unknown) => {
  if (__DEV__) {
    console.log(`[GoogleLogin] ${step}`, data ?? '');
  }
};

/**
 * The real error, also in release builds (adb logcat, tag ReactNativeJS):
 * the screen shows a short text, this shows why. Never pass a token to this.
 */
export const logGoogleError = (step: string, data: unknown) => {
  console.warn(`[GoogleLogin] ${step}`, JSON.stringify(data));
};

// Built into Hermes; React Native has no type for it.
declare const atob: (text: string) => string;

/** Who the token is for: `aud` must be the ID the backend checks. */
const readClaims = (idToken: string) => {
  try {
    const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(
      atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')),
    );
    return {
      aud: claims.aud,
      azp: claims.azp,
      iss: claims.iss,
      exp: claims.exp,
    };
  } catch {
    return 'could not read token';
  }
};

const describeError = (code: string | undefined): string => {
  if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
    return 'Google Play services is missing or out of date on this phone.';
  }
  if (code === statusCodes.IN_PROGRESS) {
    return 'Google sign-in is already open.';
  }
  if (code === '7') {
    return 'No internet connection. Please check your network and try again.';
  }
  return 'Google sign-in failed. Please try again or use your phone or email.';
};

/** Opens the Google account picker and returns the idToken for the backend. */
export const getGoogleIdToken = async (): Promise<GoogleResult> => {
  try {
    logGoogle('1. start', { webClientId: GOOGLE_WEB_CLIENT_ID });
    GoogleSignin.configure({
      webClientId: GOOGLE_WEB_CLIENT_ID,
      iosClientId: GOOGLE_IOS_CLIENT_ID,
    });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    logGoogle('2. Play services OK');

    // Forget the last account, so the picker always opens.
    await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') {
      logGoogle('3. cancelled by the user');
      return { type: 'cancelled' };
    }

    const { idToken } = response.data;
    if (!idToken) {
      logGoogleError('STOP: Google gave no idToken', {
        hint: 'webClientId must be the Web client (type 3) of the same project as the Android client.',
      });
      return {
        type: 'error',
        message:
          'Google sign-in is not fully set up yet. Please use your phone or email.',
      };
    }
    logGoogle('4. idToken received', readClaims(idToken));
    return { type: 'success', idToken };
  } catch (err: unknown) {
    const code = isErrorWithCode(err) ? String(err.code) : undefined;
    if (code === statusCodes.SIGN_IN_CANCELLED) {
      logGoogle('3. cancelled by the user');
      return { type: 'cancelled' };
    }
    logGoogleError('FAILED at Google', {
      code,
      message: err instanceof Error ? err.message : String(err),
      hint:
        code === '10' || code === 'DEVELOPER_ERROR'
          ? 'No Android OAuth client for this package name + SHA-1, or the web client is from another project.'
          : undefined,
    });
    return { type: 'error', message: describeError(code) };
  }
};
