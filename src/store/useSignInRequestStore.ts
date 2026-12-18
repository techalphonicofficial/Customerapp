/**
 * Asks the main screen to open the sign-in screen, e.g. after "Sign out and
 * continue with this phone number" (409 phone_in_use, /docs/customer
 * section 4), where the setup screen has no way to open it itself.
 *
 * `phone` is the number that answered phone_in_use: the sign-in screen
 * starts with it filled in (and takes it, so it is used once).
 */
import { create } from 'zustand';

type SignInRequestState = {
  requested: boolean;
  /** Number to fill in on the sign-in screen (+E.164 or as typed). */
  phone: string | null;
  request: () => void;
  /** Only clears the request; the phone waits for the sign-in screen. */
  clear: () => void;
  setPhone: (phone: string | null) => void;
  /** Returns the phone to fill in once, then forgets it. */
  takePhone: () => string | null;
};

export const useSignInRequestStore = create<SignInRequestState>((set, get) => ({
  requested: false,
  phone: null,
  request: () => set({ requested: true }),
  clear: () => set({ requested: false }),
  setPhone: phone => set({ phone: phone?.trim() || null }),
  takePhone: () => {
    const { phone } = get();
    if (phone) {
      set({ phone: null });
    }
    return phone;
  },
}));
