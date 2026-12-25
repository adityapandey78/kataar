import { addressLine } from '@kataar/shared';

/** An event as somebody's own calendar has it. */
export interface CalendarEntry {
  id: string;
  name: string;
  startsAt: string;
  /** Null: nobody has said. */
  endsAt: string | null;
  /** Filled in by a form. The event's page shows it, because it helps to plan. In a calendar it would stand beside other plans as a fact. */
  endIsGuess: boolean;
  venue: string;
  address: string | null;
  city: string | null;
  /** The event's page. */
  url: string;
}

/** RFC 5545, 3.1. In octets, not in letters. */
const LINE_OCTETS = 75;

/** 20300115T143000Z: in UTC, so the calendar shows it in the time of wherever its owner is. */
const inUtc = (iso: string) => new Date(iso).toISOString().replaceAll(/[-:]|\.\d+/g, '');
const endSaid = ({ endsAt, endIsGuess }: CalendarEntry) => (endIsGuess ? null : endsAt);
const placeOf = (entry: CalendarEntry) =>
  [entry.venue, addressLine(entry)].filter(Boolean).join(', ');

/** Text as RFC 5545, 3.3.11 wants it: what an organizer wrote can neither end its line nor begin another. */
const escaped = (text: string) =>
  text
    .replaceAll(/[\\;,]/g, String.raw`\$&`)
    .replaceAll(/\r\n|[\r\n]/g, String.raw`\n`)
    // oxlint-disable-next-line no-control-regex
    .replaceAll(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');

/** A line that is too long goes on in the next one, after a space. */
const folded = (line: string): string => {
  const encoder = new TextEncoder();
  let used = 0;
  let text = '';
  for (const letter of line) {
    const size = encoder.encode(letter).length;
    if (used + size > LINE_OCTETS) {
      text += '\r\n ';
      used = 1;
    }
    text += letter;
    used += size;
  }
  return text;
};

/** An .ics file, which the calendar of every phone and computer can read. `now` says which of two files about the same event is newer. */
export const calendarFile = (entry: CalendarEntry, now: string): string => {
  const end = endSaid(entry);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kataar//Tickets//EN',
    'BEGIN:VEVENT',
    `UID:${entry.id}@kataar`,
    `DTSTAMP:${inUtc(now)}`,
    `DTSTART:${inUtc(entry.startsAt)}`,
    ...(end ? [`DTEND:${inUtc(end)}`] : []),
    `SUMMARY:${escaped(entry.name)}`,
    `LOCATION:${escaped(placeOf(entry))}`,
    // Many calendars do not show the URL
    `DESCRIPTION:${escaped(entry.url)}`,
    `URL:${entry.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return lines.map(folded).join('\r\n');
};

/** Opens Google Calendar with everything filled in. A plain link: Google hears nothing until somebody presses it. */
export const googleCalendarLink = (entry: CalendarEntry): string => {
  const dates = `${inUtc(entry.startsAt)}/${inUtc(endSaid(entry) ?? entry.startsAt)}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: entry.name, dates, location: placeOf(entry), details: entry.url })}`;
};
