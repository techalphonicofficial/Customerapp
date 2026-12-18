# Valiant Limo Toronto — Driver / Customer App Documentation

Complete technical documentation of all libraries, project structure, screens, APIs, Zustand stores, and encrypted MMKV token persistence used in this React Native project.

---

## 1. Tech Stack & Installed Libraries

### Production Dependencies (`package.json`)

| Library | Version | Purpose |
| :--- | :--- | :--- |
| `react` | `19.3.0` | Core React UI library |
| `react-native` | `0.88.2` | Cross-platform native mobile framework (Android & iOS) |
| `react-native-safe-area-context` | `^5.5.2` | Safe-area notch, status bar, and bottom navigation inset handling |
| `zustand` | `^5.1.0` | Lightweight global state management & `persist` middleware |
| `react-native-mmkv` | `^4.3.2` | Fast synchronous & encrypted key-value local storage |
| `react-native-nitro-modules` | `^0.37.2` | Native C++/JSI Nitro runtime required by `react-native-mmkv` v4 |
| `@react-native/new-app-screen` | `0.88.2` | Default React Native template package |

### Dev Dependencies (`package.json`)

| Library | Version | Purpose |
| :--- | :--- | :--- |
| `typescript` | `^6.0.3` | Static type checking (`npx tsc --noEmit`) |
| `eslint` & `@react-native/eslint-config` | `^8.19.0` / `0.88.2` | Code linting (`npm run lint`) |
| `jest` & `@react-native/jest-preset` | `^29.6.3` / `0.88.2` | Unit testing (`npm test`) |
| `react-test-renderer` | `19.3.0` | React component test rendering |
| `prettier` | `2.8.8` | Code formatting |

---

## 2. Project Folder Structure

```text
Driver/
├── App.tsx                                # App entry: fetches app-config & manages Splash -> Login -> Home flow
├── PROJECT_SETUP.md                       # This project documentation
└── src/
    ├── api/
    │   ├── baseUrl.ts                     # Base URL (http://192.168.0.166:4000) & request timeout
    │   ├── endpoints.ts                   # Centralized API endpoint constants
    │   ├── apiClient.ts                   # Fetch wrapper (Bearer token, query params, timeout, ApiError)
    │   └── index.ts                       # Barrel exports for API module
    ├── storage/
    │   ├── mmkvStorage.ts                 # Encrypted MMKV instance + Zustand StateStorage adapter
    │   └── index.ts                       # Barrel export for storage
    ├── store/
    │   ├── useApiStore.ts                 # Generic Zustand API request helper store
    │   ├── useAppConfigStore.ts           # Zustand store for /v1/public/app-config (businessName, logo, OTP/auth config)
    │   ├── useAuthStore.ts                # Zustand + MMKV persisted auth store (OTP send/verify, tokens, account)
    │   └── index.ts                       # Barrel exports for all stores & types
    ├── screen/
    │   ├── SplashScreen.tsx               # 5-second centered logo splash screen (API logo + local fallback)
    │   ├── LoginScreen.tsx                # Luxury phone OTP + Google/Facebook login screen
    │   ├── BottomTabScreen.tsx            # White floating bottom tab bar (Home, Journeys, Help) + scroll car button
    │   ├── HomeScreen.tsx                 # Full-screen car hero, grey destination input, Recommended & 4 Journey cards
    │   ├── JourneysScreen.tsx             # Journeys tab screen
    │   └── HelpScreen.tsx                 # Support phone, email & live API config status screen
    └── assest/
        └── images/
            ├── carlogo.webp               # Valiant Limo Toronto brand logo
            ├── homecar.jpg                # Full-screen portrait luxury sedan hero image
            ├── recommended.jpg            # Chauffeur opening door twilight image
            ├── journey_airport.jpg        # Airport Transfer card image
            ├── journey_hourly.jpg         # Hourly & Full Day Hire card image
            ├── journey_city.jpg           # City-to-City Journeys card image
            └── journey_corporate.jpg      # Corporate Journeys card image
```

---

## 3. App Navigation Flow

1. **`SplashScreen` (`5 seconds`)** — Displays centered logo (`config.logo` from API if available, otherwise `carlogo.webp`) and automatically navigates to `LoginScreen`.
2. **`LoginScreen`** — Collects mobile number + country code + SMS/Voice channel, sends OTP, verifies 6-digit OTP, saves `accessToken`, `refreshToken`, and `account` into encrypted MMKV, then navigates to `BottomTabScreen`.
3. **`BottomTabScreen`** — Floating white bottom tab bar with **Home**, **Journeys**, and **Help** tabs. Scrolling `HomeScreen` smoothly slides out a side **Car** quick-scroll button.

---

## 4. Integrated APIs

**Base URL:** `http://192.168.0.166:4000` (configured in `src/api/baseUrl.ts`)

| Endpoint | Method | Purpose | Store / Action |
| :--- | :--- | :--- | :--- |
| `/v1/public/app-config` | `GET` | Loads business name, logo, support phone/email, currency, timezone, auth methods, and OTP rules on app startup | `useAppConfigStore.fetchAppConfig()` |
| `/v1/customer/auth/otp/send` | `POST` | Sends SMS or Voice OTP (`{ phone, channel }`) and stores `otpId`, `resendInSeconds`, `codeLength`, `devCode` | `useAuthStore.sendOtp(phone, channel)` |
| `/v1/customer/auth/otp/verify` | `POST` | Verifies OTP (`{ otpId, code, device: { platform, deviceName } }`) and handles `{ error: { code, message } }` | `useAuthStore.verifyOtp(code)` |

---

## 5. Encrypted Token Persistence (MMKV + Zustand)

- **Adapter:** `src/storage/mmkvStorage.ts` creates an encrypted MMKV storage (`id: 'valiant-limo-auth-storage'`) using `createMMKV(...)` with a safe in-memory fallback for Jest test environments.
- **Persisted Auth Fields (`useAuthStore`):**
  - `accessToken`
  - `refreshToken`
  - `expiresIn` & `tokenExpiresAt`
  - `isNewAccount`
  - `account` (`id`, `type`, `name`, `email`, `phone`, `phoneVerified`, `signInMethods`, `createdAt`, etc.)
  - `nextStep`
  - `isAuthenticated`
- **Automatic Header Sync:** On both `verifyOtp` success and Zustand store rehydration (`onRehydrateStorage`), `setAuthToken(accessToken)` and `setRefreshToken(refreshToken)` sync with `src/api/apiClient.ts` so every authenticated API call automatically includes `Authorization: Bearer <accessToken>`.

---

## 6. Build & Verification Commands

> **Important:** Because `react-native-mmkv` and `react-native-nitro-modules` include native C++ modules, run a native rebuild once before testing on a device/emulator:

```bash
# Rebuild Android app (required after adding react-native-mmkv)
npx react-native run-android

# Rebuild iOS app (Mac only)
cd ios && pod install && cd .. && npx react-native run-ios

# Code quality checks
npx tsc --noEmit
npm run lint
npm test -- --watchAll=false
```
