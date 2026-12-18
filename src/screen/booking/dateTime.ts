/**
 * Date and time picking in the business time zone (general.timezone), never
 * the phone's. A calendar day is kept as the UTC midnight of that date, so
 * no phone time zone leaks in; a time as hour (0-23) + minute.
 */
import { fromLocalTime, toLocalTime } from '../../api';

export const DAY_MS = 86400000;
export const MINUTE_STEP = 5;
/** Last time of a day that can be chosen (23:55). */
const LAST_SLOT = 24 * 60 - MINUTE_STEP;

const MONTH_NAMES =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const WEEKDAY_NAMES =
  'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');

export type Clock = { hour: number; minute: number };

/** UTC midnight of a calendar date. */
export const dayOf = (t: { year: number; month: number; day: number }) =>
  Date.UTC(t.year, t.month - 1, t.day);

/** The calendar day of an instant, in the business time zone. */
export const dayOfInstant = (date: Date, timeZone: string) =>
  dayOf(toLocalTime(date, timeZone));

export const clockOf = (iso: string, timeZone: string): Clock => {
  const t = toLocalTime(new Date(iso), timeZone);
  return { hour: t.hour, minute: t.minute };
};

/** Day + wall-clock time in the business time zone → UTC ISO. */
export const toIso = (day: number, clock: Clock, timeZone: string) => {
  const d = new Date(day);
  return fromLocalTime(
    {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: clock.hour,
      minute: clock.minute,
    },
    timeZone,
  ).toISOString();
};

/**
 * What may be chosen: from `minimum` (an instant, rounded up to the
 * minute) to the end of `lastDay`.
 */
export type Limits = {
  /** First calendar day that has at least one time left. */
  firstDay: number;
  lastDay: number;
  /** Day of the minimum and its minute of the day. */
  minDay: number;
  minMinute: number;
};

export const limitsOf = (
  minimum: string,
  maxAdvanceDays: number,
  timeZone: string,
  now = new Date(),
): Limits => {
  const ms = Math.ceil(new Date(minimum).getTime() / 60000) * 60000;
  const t = toLocalTime(new Date(ms), timeZone);
  const minDay = dayOf(t);
  const minMinute = t.hour * 60 + t.minute;
  return {
    firstDay: minMinute > LAST_SLOT ? minDay + DAY_MS : minDay,
    lastDay: dayOfInstant(now, timeZone) + maxAdvanceDays * DAY_MS,
    minDay,
    minMinute,
  };
};

export const isDayAllowed = (day: number, limits: Limits) =>
  day >= limits.firstDay && day <= limits.lastDay;

/** A time on `day` that is not before the minimum. */
export const isTimeAllowed = (day: number, clock: Clock, limits: Limits) =>
  day > limits.minDay ||
  (day === limits.minDay && clock.hour * 60 + clock.minute >= limits.minMinute);

/** The first allowed 5-minute time at or after `clock` (null: none left). */
export const firstAllowedFrom = (
  day: number,
  clock: Clock,
  limits: Limits,
): Clock | null => {
  const start =
    Math.ceil((clock.hour * 60 + clock.minute) / MINUTE_STEP) * MINUTE_STEP;
  for (let m = start; m <= LAST_SLOT; m += MINUTE_STEP) {
    const slot = { hour: Math.floor(m / 60), minute: m % 60 };
    if (isTimeAllowed(day, slot, limits)) {
      return slot;
    }
  }
  return null;
};

/** The phone's clock setting (12 h with AM/PM, or 24 h); 12 h if unknown. */
export const uses24HourClock = (): boolean => {
  try {
    const options = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
    }).resolvedOptions() as Intl.ResolvedDateTimeFormatOptions & {
      hourCycle?: string;
      hour12?: boolean;
    };
    if (options.hourCycle) {
      return options.hourCycle === 'h23' || options.hourCycle === 'h24';
    }
    if (typeof options.hour12 === 'boolean') {
      return !options.hour12;
    }
  } catch {
    // Older engines: keep the 12-hour clock.
  }
  return false;
};

/** "America/Toronto" → "Toronto", "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export const cityOf = (timeZone: string) =>
  (timeZone.split('/').pop() || timeZone).replace(/_/g, ' ');

/** "Thu 18 Dec 2026" */
export const shortDate = (day: number) => {
  const d = new Date(day);
  return `${WEEKDAY_NAMES[d.getUTCDay()].slice(
    0,
    3,
  )} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(
    0,
    3,
  )} ${d.getUTCFullYear()}`;
};

/** "Thursday 18 December 2026" (screen readers). */
export const longDate = (day: number) => {
  const d = new Date(day);
  return `${WEEKDAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${
    MONTH_NAMES[d.getUTCMonth()]
  } ${d.getUTCFullYear()}`;
};

export const monthTitle = (year: number, monthIndex: number) =>
  `${MONTH_NAMES[monthIndex]} ${year}`;

/** "3:30 PM" or "15:30". */
export const clockText = ({ hour, minute }: Clock, h24: boolean) => {
  const mm = String(minute).padStart(2, '0');
  return h24
    ? `${String(hour).padStart(2, '0')}:${mm}`
    : `${hour % 12 || 12}:${mm} ${hour < 12 ? 'AM' : 'PM'}`;
};
