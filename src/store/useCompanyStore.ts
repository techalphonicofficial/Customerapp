/**
 * Corporate accounts (see /docs/customer, section 15): the customer's
 * company, their enquiry, and the enquiry form. The form's choices and
 * fields come from the API: the office changes them in the admin panel.
 */
import { create } from 'zustand';
import { apiClient, ApiError, ENDPOINTS } from '../api';
import { useAuthStore } from './useAuthStore';

export type CompanyKind = 'business' | 'agency';
export type CompanyRole = 'admin' | 'member';

export type Company = {
  id: string;
  name: string;
  kind: CompanyKind;
  status: 'active' | 'suspended';
  role: CompanyRole;
  billing: 'invoice' | 'own';
  /** true → step 7 also offers "Company invoice ({name})". */
  canBookOnInvoice: boolean;
  /** Filled for a company admin only. */
  members: { name: string | null; role: CompanyRole }[];
};

export type CompanyEnquiry = {
  id: string;
  kind: CompanyKind;
  name: string;
  /** new / contacted → "We have your enquiry"; closed → a new form. */
  status: 'new' | 'contacted' | 'converted' | 'closed';
  createdAt: string;
};

export type CompanyState = {
  company: Company | null;
  enquiry: CompanyEnquiry | null;
};

export type EnquiryFieldType =
  | 'text'
  | 'email'
  | 'phone'
  | 'url'
  | 'select'
  | 'country'
  | 'multiline';

export type EnquiryField = {
  code: string;
  /** The value is sent under this key. */
  key: string;
  label: string;
  /** Unknown types are shown as plain text boxes. */
  type: EnquiryFieldType | string;
  required: boolean;
  placeholder: string;
  options?: string[];
};

export type EnquiryKindForm = {
  title: string;
  description: string;
  intro: string;
  fields: EnquiryField[];
};

export type EnquiryForm = Record<CompanyKind, EnquiryKindForm>;

export type EnquiryValues = Record<string, string | null>;

export type CompanyResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: string | null;
      message: string;
      /** fields_required: the keys still empty. */
      fields?: string[];
    };

type CompanyStoreState = {
  /** null until loaded (or when signed out). */
  data: CompanyState | null;
  isLoading: boolean;
  error: string | null;
  form: EnquiryForm | null;
  isFormLoading: boolean;
  formError: string | null;

  /** GET /v1/customer/company (signed in only). */
  fetchCompany: () => Promise<CompanyState | null>;
  /** GET /v1/public/company-enquiry-form. */
  fetchForm: () => Promise<EnquiryForm | null>;
  /** POST /v1/customer/company-enquiries. */
  sendEnquiry: (
    kind: CompanyKind,
    values: EnquiryValues,
  ) => Promise<CompanyResult<CompanyEnquiry>>;
  reset: () => void;
};

const messageOf = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const INITIAL = {
  data: null,
  isLoading: false,
  error: null,
  form: null,
  isFormLoading: false,
  formError: null,
};

export const useCompanyStore = create<CompanyStoreState>((set, get) => ({
  ...INITIAL,

  fetchCompany: async () => {
    if (!useAuthStore.getState().isAuthenticated) {
      set({ data: null, isLoading: false, error: null });
      return null;
    }
    set({ isLoading: true, error: null });
    try {
      const response = await apiClient.get<{ data: CompanyState }>(
        ENDPOINTS.COMPANY.ME,
      );
      const data = {
        company: response.data?.company ?? null,
        enquiry: response.data?.enquiry ?? null,
      };
      set({ data, isLoading: false });
      return data;
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: messageOf(err, 'Could not load your corporate account.'),
      });
      return get().data;
    }
  },

  fetchForm: async () => {
    set({ isFormLoading: true, formError: null });
    try {
      const response = await apiClient.get<{ data: EnquiryForm }>(
        ENDPOINTS.PUBLIC.COMPANY_ENQUIRY_FORM,
        { token: null },
      );
      set({ form: response.data, isFormLoading: false });
      return response.data;
    } catch (err: unknown) {
      set({
        isFormLoading: false,
        formError: messageOf(err, 'Could not load the form.'),
      });
      return null;
    }
  },

  sendEnquiry: async (kind, values) => {
    // Empty optional fields are left out.
    const body: Record<string, string> = {};
    Object.entries(values).forEach(([key, value]) => {
      const text = value?.trim();
      if (text) {
        body[key] = text;
      }
    });
    try {
      const response = await apiClient.post<{ data: CompanyEnquiry }>(
        ENDPOINTS.COMPANY.ENQUIRIES,
        { ...body, kind },
      );
      const current = get().data;
      set({
        data: { company: current?.company ?? null, enquiry: response.data },
      });
      return { ok: true, data: response.data };
    } catch (err: unknown) {
      const details =
        err instanceof ApiError
          ? (err.data as { error?: { details?: { fields?: unknown } } } | null)
              ?.error?.details
          : undefined;
      const fields = Array.isArray(details?.fields)
        ? details.fields.filter((f): f is string => typeof f === 'string')
        : undefined;
      return {
        ok: false,
        code: err instanceof ApiError ? err.code ?? null : null,
        message: messageOf(err, 'Could not send your enquiry.'),
        fields,
      };
    }
  },

  reset: () => set(INITIAL),
}));

// Never show one account's company to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useCompanyStore.getState().reset();
  }
});
