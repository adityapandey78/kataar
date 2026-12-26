import { addressLine } from '@kataar/shared';
import type { CalendarEntry } from '@/common/types/helpers';

/** RFC 5545, 3.1. In octets, not in letters. */
const LINE_OCTETS = 75;

/** In UTC, so the calendar shows it in the time of wherever its owner is. */
const inUtc = (iso: string) => new Date(iso).toISOString().replaceAll(/[-:]|\.\d+/g, '');
const knownEnd = ({ endsAt, endIsGuess }: CalendarEntry) => (endIsGuess ? null : endsAt);
const locationText = (entry: CalendarEntry) =>
  [entry.venue, addressLine(entry)].filter(Boolean).join(', ');

/** Text as RFC 5545, 3.3.11 wants it: what an organizer wrote can neither end its line nor begin another. */
const escapeText = (text: string) =>
  text
    .replaceAll(/[\\;,]/g, String.raw`\$&`)
    .replaceAll(/\r\n|[\r\n]/g, String.raw`\n`)
    // oxlint-disable-next-line no-control-regex
    .replaceAll(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');

const foldLine = (line: string): string => {
  const encoder = new TextEncoder();
  let usedOctets = 0;
  let folded = '';
  for (const letter of line) {
    const size = encoder.encode(letter).length;
    if (usedOctets + size > LINE_OCTETS) {
      folded += '\r\n ';
      usedOctets = 1;
    }
    folded += letter;
    usedOctets += size;
  }
  return folded;
};

/** `now` says which of two files about the same event is newer. */
export const calendarFile = (entry: CalendarEntry, now: string): string => {
  const end = knownEnd(entry);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kataar//Tickets//EN',
    'BEGIN:VEVENT',
    `UID:${entry.id}@kataar`,
    `DTSTAMP:${inUtc(now)}`,
    `DTSTART:${inUtc(entry.startsAt)}`,
    ...(end ? [`DTEND:${inUtc(end)}`] : []),
    `SUMMARY:${escapeText(entry.name)}`,
    `LOCATION:${escapeText(locationText(entry))}`,
    // Many calendars do not show the URL
    `DESCRIPTION:${escapeText(entry.url)}`,
    `URL:${entry.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return lines.map(foldLine).join('\r\n');
};

/** A plain link: Google hears nothing until somebody presses it. */
export const googleCalendarLink = (entry: CalendarEntry): string => {
  const dates = `${inUtc(entry.startsAt)}/${inUtc(knownEnd(entry) ?? entry.startsAt)}`;
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: entry.name,
    dates,
    location: locationText(entry),
    details: entry.url,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
};
