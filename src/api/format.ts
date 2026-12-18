export type LocalTime = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
};

export const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(
  ' ',
);
const WEEKDAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');

/** The API sends money as integer cents. */
export const formatMoney = (cents: number): string => {
  const [whole, fraction] = (Math.abs(cents) / 100).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${cents < 0 ? '-' : ''}$${grouped}.${fraction}`;
};

const formatters: Record<string, Intl.DateTimeFormat> = {};

/** Wall-clock time of an instant in the business timezone (not the phone's). */
export const toLocalTime = (date: Date, timeZone: string): LocalTime => {
  formatters[timeZone] ??= new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  const parts: Record<string, number> = {};
  formatters[timeZone].formatToParts(date).forEach(part => {
    parts[part.type] = Number(part.value);
  });
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour % 24,
    minute: parts.minute,
  };
};

const asUtcMs = (t: LocalTime) =>
  Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);

/** Wall-clock time in the business timezone -> instant (handles DST). */
export const fromLocalTime = (local: LocalTime, timeZone: string): Date => {
  const wanted = asUtcMs(local);
  const offsetAt = (ms: number) =>
    asUtcMs(toLocalTime(new Date(ms), timeZone)) - ms;
  const firstGuess = wanted - offsetAt(wanted);
  return new Date(wanted - offsetAt(firstGuess));
};

export const formatTime = (hour: number, minute: number): string =>
  `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${
    hour < 12 ? 'AM' : 'PM'
  }`;

export const formatDateTime = (iso: string, timeZone: string): string => {
  const t = toLocalTime(new Date(iso), timeZone);
  const weekday =
    WEEKDAYS[new Date(Date.UTC(t.year, t.month - 1, t.day)).getUTCDay()];
  return `${weekday}, ${MONTHS[t.month - 1]} ${t.day} • ${formatTime(
    t.hour,
    t.minute,
  )}`;
};
