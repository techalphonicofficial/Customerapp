import { API_BASE_URL, API_TIMEOUT_MS } from './baseUrl';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type QueryParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export type ApiRequestOptions = {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  params?: QueryParams;
  token?: string | null;
  timeoutMs?: number;
};

export class ApiError extends Error {
  status: number;
  data: unknown;
  code?: string;

  constructor(message: string, status: number, data?: unknown, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.code = code;
  }
}

let authToken: string | null = null;
let refreshToken: string | null = null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
};

export const getAuthToken = () => authToken;

export const setRefreshToken = (token: string | null) => {
  refreshToken = token;
};

export const getRefreshToken = () => refreshToken;

/** `error.details` of an API error (always an object, maybe empty). */
export type ErrorDetails = Record<string, unknown>;

export const getErrorDetails = (err: unknown): ErrorDetails => {
  if (!(err instanceof ApiError)) {
    return {};
  }
  const body = err.data as { error?: { details?: unknown } } | null;
  const details = body?.error?.details;
  return details && typeof details === 'object'
    ? (details as ErrorDetails)
    : {};
};

/** details.retryAfterSeconds of a 429 answer, when the API sends it. */
export const getRetryAfterSeconds = (err: unknown): number | null => {
  const value = getErrorDetails(err).retryAfterSeconds;
  return typeof value === 'number' && value > 0 ? Math.ceil(value) : null;
};

/**
 * "Too many tries, please wait" for 429 rate_limited / otp_limit
 * (plus "Try again in N seconds" when the API says how long); null otherwise.
 */
export const getRateLimitMessage = (err: unknown): string | null => {
  if (
    !(err instanceof ApiError) ||
    (err.code !== 'rate_limited' && err.code !== 'otp_limit')
  ) {
    return null;
  }
  const wait = getRetryAfterSeconds(err);
  return wait
    ? `Too many tries, please wait. Try again in ${wait} seconds.`
    : 'Too many tries, please wait.';
};

/** 403 answers about the whole account, from any call. */
export type AccountProblem =
  | 'account_blocked'
  | 'account_not_ready'
  | 'wrong_app';

const ACCOUNT_PROBLEMS: readonly string[] = [
  'account_blocked',
  'account_not_ready',
  'wrong_app',
];

type SessionHandlers = {
  /** Gets a new token pair. Resolves to the new access token, or null. */
  refresh: () => Promise<string | null>;
  /** The session is gone (signed out elsewhere, account deleted). */
  onSessionEnded: () => void;
  /** 403 account_blocked / account_not_ready / wrong_app from any call. */
  onAccountProblem?: (
    code: AccountProblem,
    details: ErrorDetails,
    error: ApiError,
  ) => void;
};

let sessionHandlers: SessionHandlers | null = null;

export const setSessionHandlers = (handlers: SessionHandlers) => {
  sessionHandlers = handlers;
};

const buildUrl = (endpoint: string, params?: QueryParams): string => {
  const normalizedBase = API_BASE_URL.replace(/\/+$/, '');
  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;

  let url = `${normalizedBase}${normalizedEndpoint}`;

  if (params) {
    const queryPairs: string[] = [];
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        queryPairs.push(
          `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
        );
      }
    });

    if (queryPairs.length > 0) {
      url += `?${queryPairs.join('&')}`;
    }
  }

  return url;
};

async function sendRequest<TResponse>(
  endpoint: string,
  options: ApiRequestOptions,
): Promise<TResponse> {
  const {
    method = 'GET',
    body,
    headers = {},
    params,
    token,
    timeoutMs = API_TIMEOUT_MS,
  } = options;

  const url = buildUrl(endpoint, params);
  const activeToken = token !== undefined ? token : authToken;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...headers,
  };

  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  if (body !== undefined && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (activeToken && !requestHeaders.Authorization) {
    requestHeaders.Authorization = `Bearer ${activeToken}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const responseData =
      response.status === 204
        ? null
        : contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : await response.text().catch(() => null);

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      let errorCode: string | undefined;

      if (typeof responseData === 'object' && responseData !== null) {
        const record = responseData as {
          message?: unknown;
          code?: unknown;
          error?: { message?: unknown; code?: unknown };
        };

        if (
          record.error &&
          typeof record.error === 'object' &&
          typeof record.error.message === 'string'
        ) {
          errorMessage = record.error.message;
          if (typeof record.error.code === 'string') {
            errorCode = record.error.code;
          }
        } else if (typeof record.message === 'string') {
          errorMessage = record.message;
          if (typeof record.code === 'string') {
            errorCode = record.code;
          }
        }
      }

      throw new ApiError(
        errorMessage,
        response.status,
        responseData,
        errorCode,
      );
    }

    return responseData as TResponse;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('Request timed out. Please try again.', 408);
    }

    const message =
      error instanceof Error
        ? error.message
        : 'Network error. Please check your connection.';
    throw new ApiError(message, 0);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiRequest<TResponse>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<TResponse> {
  try {
    return await requestWithRefresh<TResponse>(endpoint, options);
  } catch (error: unknown) {
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.code &&
      ACCOUNT_PROBLEMS.includes(error.code)
    ) {
      sessionHandlers?.onAccountProblem?.(
        error.code as AccountProblem,
        getErrorDetails(error),
        error,
      );
    }
    throw error;
  }
}

async function requestWithRefresh<TResponse>(
  endpoint: string,
  options: ApiRequestOptions,
): Promise<TResponse> {
  const tokenUsed = authToken;
  try {
    return await sendRequest<TResponse>(endpoint, options);
  } catch (error: unknown) {
    const usesSession = options.token === undefined && tokenUsed !== null;
    if (!usesSession || !(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }
    if (error.code === 'session_ended') {
      sessionHandlers?.onSessionEnded();
      throw error;
    }
    if (error.code !== 'token_expired') {
      throw error;
    }
    // Another request may already have refreshed while this one was in flight.
    const freshToken =
      authToken !== tokenUsed ? authToken : await sessionHandlers?.refresh();
    if (!freshToken) {
      throw error;
    }
    return sendRequest<TResponse>(endpoint, options);
  }
}

export const apiClient = {
  get: <TResponse>(
    endpoint: string,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(endpoint, { ...options, method: 'GET' }),

  post: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(endpoint, { ...options, method: 'POST', body }),

  put: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(endpoint, { ...options, method: 'PUT', body }),

  patch: <TResponse>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(endpoint, { ...options, method: 'PATCH', body }),

  delete: <TResponse>(
    endpoint: string,
    options?: Omit<ApiRequestOptions, 'method'>,
  ) => apiRequest<TResponse>(endpoint, { ...options, method: 'DELETE' }),
};
