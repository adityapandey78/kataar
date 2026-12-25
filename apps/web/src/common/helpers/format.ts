const LOCALE = 'en-IN';

/** Formats an amount in the currency's smallest unit. Whole amounts drop the decimals. */
export const formatMoney = (minor: number, currency: string): string => {
  const format = new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    trailingZeroDisplay: 'stripIfInteger',
  });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** digits);
};

export const formatPrice = (minor: number, currency: string): string => {
  return minor === 0 ? 'Free' : formatMoney(minor, currency);
};

/** "From ₹900", or "Free" when something costs nothing. */
export const formatFrom = ({
  priceMinor,
  currency,
}: {
  priceMinor: number;
  currency: string;
}): string => {
  return priceMinor === 0 ? 'Free' : `From ${formatMoney(priceMinor, currency)}`;
};

export const formatCount = (count: number): string => {
  return new Intl.NumberFormat(LOCALE).format(count);
};

export interface EventDate {
  weekday: string;
  day: string;
  month: string;
  year: string;
  /** "7:30 pm", and "12 noon", which nobody takes for midnight. */
  time: string;
}

/** The event's date in its own timezone. Built from parts because Node and browsers disagree on the spaces between them. */
export const eventDate = (iso: string, timeZone: string): EventDate => {
  const parts = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  const time = `${part('hour')}:${part('minute')} ${part('dayPeriod').toLowerCase().replaceAll('.', '')}`;
  return {
    weekday: part('weekday'),
    day: part('day'),
    // Some ICU versions say "Sept", others "Sep"
    month: part('month').slice(0, 3),
    year: part('year'),
    time: time === '12:00 pm' ? '12 noon' : time,
  };
};

export const formatDay = (iso: string, timeZone: string): string => {
  const { weekday, day, month } = eventDate(iso, timeZone);
  return `${weekday} ${day} ${month}`;
};

export const formatDayTime = (iso: string, timeZone: string): string => {
  return `${formatDay(iso, timeZone)}, ${eventDate(iso, timeZone).time}`;
};

/** For something near, where the weekday says no more: 2 Jan, 7:30 pm. */
export const formatDateTime = (iso: string, timeZone: string): string => {
  const { day, month, time } = eventDate(iso, timeZone);
  return `${day} ${month}, ${time}`;
};

/** Seconds as m:ss, never below zero. */
export const formatCountdown = (seconds: number): string => {
  const left = Math.max(0, Math.floor(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

export const people = (count: number): string =>
  count === 1 ? '1 person' : `${formatCount(count)} people`;

export const plural = (count: number, one: string): string => {
  return `${formatCount(count)} ${one}${count === 1 ? '' : 's'}`;
};
