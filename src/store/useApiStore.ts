import { create } from 'zustand';
import { apiClient, ApiError, ApiRequestOptions, setAuthToken } from '../api';

type ApiStoreState = {
  token: string | null;
  loading: boolean;
  error: string | null;
  setToken: (token: string | null) => void;
  clearToken: () => void;
  clearError: () => void;
  request: <TResponse>(fn: () => Promise<TResponse>) => Promise<TResponse>;
  get: <TResponse>(
    endpoint: string,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => Promise<TResponse>;
  post: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => Promise<TResponse>;
  put: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => Promise<TResponse>;
  patch: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => Promise<TResponse>;
  remove: <TResponse>(
    endpoint: string,
    options?: Omit<ApiRequestOptions, 'method'>,
  ) => Promise<TResponse>;
};

export const useApiStore = create<ApiStoreState>((set, get) => ({
  token: null,
  loading: false,
  error: null,

  setToken: token => {
    setAuthToken(token);
    set({ token });
  },

  clearToken: () => {
    setAuthToken(null);
    set({ token: null });
  },

  clearError: () => set({ error: null }),

  request: async fn => {
    set({ loading: true, error: null });
    try {
      const response = await fn();
      set({ loading: false });
      return response;
    } catch (err: unknown) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.';
      set({ loading: false, error: message });
      throw err;
    }
  },

  get: (endpoint, options) =>
    get().request(() => apiClient.get(endpoint, options)),

  post: (endpoint, body, options) =>
    get().request(() => apiClient.post(endpoint, body, options)),

  put: (endpoint, body, options) =>
    get().request(() => apiClient.put(endpoint, body, options)),

  patch: (endpoint, body, options) =>
    get().request(() => apiClient.patch(endpoint, body, options)),

  remove: (endpoint, options) =>
    get().request(() => apiClient.delete(endpoint, options)),
}));
