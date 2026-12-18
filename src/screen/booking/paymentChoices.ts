/**
 * Ways to pay on step 7 (guide 10c, 14c, 15): signed in → the ones
 * GET /v1/customer/me/preferences allows, guests → app-config
 * payment.methods. "Company invoice" only when the company allows it.
 */
import {
  useAppConfigStore,
  useAuthStore,
  useCompanyStore,
  useProfileStore,
} from '../../store';
import type { BookingPaymentMethod } from '../../store/bookingTypes';

const KNOWN: readonly string[] = ['cash', 'card', 'in_car', 'invoice'];

const isKnown = (method: string): method is BookingPaymentMethod =>
  KNOWN.includes(method);

export type PaymentChoices = {
  methods: BookingPaymentMethod[];
  /** Where the choice starts: the customer's default, else the first. */
  initial: BookingPaymentMethod | null;
  companyName: string | null;
  /** Preferences or company still loading (signed in only). */
  isLoading: boolean;
};

export const usePaymentChoices = (): PaymentChoices => {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const configMethods = useAppConfigStore(
    state => state.config.booking.paymentMethods,
  ) as readonly string[];
  const preferences = useProfileStore(state => state.preferences);
  const companyData = useCompanyStore(state => state.data);
  const isCompanyLoading = useCompanyStore(state => state.isLoading);

  const prefs = isAuthenticated ? preferences.data : null;
  const base: readonly string[] = prefs
    ? prefs.choices.paymentMethods
    : configMethods;
  const methods: BookingPaymentMethod[] = base
    .filter(isKnown)
    .filter(method => method !== 'invoice');

  const company = isAuthenticated ? companyData?.company ?? null : null;
  const canInvoice = !isAuthenticated
    ? false
    : companyData
    ? Boolean(company?.canBookOnInvoice)
    : Boolean(prefs?.choices.paymentMethods.includes('invoice'));
  if (canInvoice) {
    methods.push('invoice');
  }

  const preferred = prefs?.defaultPaymentMethod ?? null;
  const initial =
    methods.find(method => method === preferred) ?? methods[0] ?? null;

  return {
    methods,
    initial,
    companyName: company?.name ?? null,
    isLoading: isAuthenticated && (preferences.isLoading || isCompanyLoading),
  };
};

export const methodLabel = (
  method: BookingPaymentMethod,
  companyName: string | null,
) => {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'card':
      return 'Card';
    case 'in_car':
      return 'Pay in car';
    case 'invoice':
      return companyName
        ? `Company invoice (${companyName})`
        : 'Company invoice';
    default:
      return String(method);
  }
};
