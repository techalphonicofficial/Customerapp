export const API_BASE_URL = 'https://demotechalphonic.tech';

export const API_TIMEOUT_MS = 15000;

/** API file links may start with "/" (stored on the API server) or be absolute. */
export const resolveMediaUrl = (rawUrl?: string | null): string | null => {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  if (/^https?:/i.test(trimmed)) {
    return trimmed;
  }
  return `${API_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};
