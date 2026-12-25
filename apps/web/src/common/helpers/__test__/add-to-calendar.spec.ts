import { describe, expect, it } from 'vitest';
import { calendarFile, googleCalendarLink } from '@/common/helpers/add-to-calendar';
import type { CalendarEntry } from '@/common/types/helpers';

const entry: CalendarEntry = {
  id: '0190c2a8-7a31-7cc5-8f0e-6f1f0e4b8a11',
  name: 'Raga at Dawn',
  startsAt: '2030-01-15T14:30:00.000Z',
  endsAt: '2030-01-15T17:30:00.000Z',
  endIsGuess: false,
  venue: 'Rang Bhavan',
  address: '12 Fort Road',
  city: 'Mumbai',
  url: 'https://kataar.test/rang/events/0190c2a8-7a31-7cc5-8f0e-6f1f0e4b8a11',
};
const NOW = '2029-12-24T06:00:00.123Z';
const file = (changed: Partial<CalendarEntry> = {}) => calendarFile({ ...entry, ...changed }, NOW);
/** The lines as a calendar reads them, after it has put folded ones together again. */
const read = (text: string) => text.replaceAll('\r\n ', '').split('\r\n');
const octets = (text: string) => new TextEncoder().encode(text).length;

describe('the calendar file of an event', () => {
  it('has the times in UTC, the name, the place and the way back to the event', () => {
    expect(read(file())).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Kataar//Tickets//EN',
      'BEGIN:VEVENT',
      'UID:0190c2a8-7a31-7cc5-8f0e-6f1f0e4b8a11@kataar',
      'DTSTAMP:20291224T060000Z',
      'DTSTART:20300115T143000Z',
      'DTEND:20300115T173000Z',
      'SUMMARY:Raga at Dawn',
      'LOCATION:Rang Bhavan\\, 12 Fort Road\\, Mumbai',
      `DESCRIPTION:${entry.url}`,
      `URL:${entry.url}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ]);
  });

  it('spans all days of an event of several, from its first start to its last end', () => {
    expect(read(file({ endsAt: '2030-01-17T18:00:00.000Z' }))).toEqual(
      expect.arrayContaining(['DTSTART:20300115T143000Z', 'DTEND:20300117T180000Z']),
    );
  });

  it('makes up no end when nobody has said one', () => {
    expect(file({ endsAt: null })).not.toContain('DTEND');
    // A form has filled one in
    expect(file({ endIsGuess: true })).not.toContain('DTEND');
  });

  it('keeps the same UID when anything about the event changes, so that a second file takes the place of the first', () => {
    const uid = (text: string) => read(text).find((line) => line.startsWith('UID:'));
    expect(uid(file({ name: 'Raga at Dusk', startsAt: '2030-01-16T14:30:00.000Z' }))).toBe(
      uid(file()),
    );
  });

  it('lets nothing an organizer wrote end its line, or begin one of its own', () => {
    const lines = read(
      file({
        name: 'Tea; cake, and a \\ slash\r\nBEGIN:VALARM\u0007',
        address: 'Lane 1\nLane 2\rLane 3',
      }),
    );
    expect(lines).toContain('SUMMARY:Tea\\; cake\\, and a \\\\ slash\\nBEGIN:VALARM');
    expect(lines).toContain('LOCATION:Rang Bhavan\\, Lane 1 Lane 2 Lane 3\\, Mumbai');
    expect(lines).not.toContain('BEGIN:VALARM');
  });

  it('folds at 75 octets, and never inside a letter', () => {
    const name = 'रंग भवन में संगीत की एक शाम 🎶 '.repeat(5).trim();
    const text = file({ name });
    expect(Math.max(...text.split('\r\n').map(octets))).toBeLessThanOrEqual(75);
    expect(text).not.toContain('\uFFFD');
    expect(read(text)).toContain(`SUMMARY:${name}`);
    // A line that is exactly full stays one
    expect(file({ name: 'a'.repeat(67) })).toContain(`\r\nSUMMARY:${'a'.repeat(67)}\r\n`);
    expect(file({ name: 'a'.repeat(68) })).toContain(`\r\nSUMMARY:${'a'.repeat(67)}\r\n a\r\n`);
  });
});

describe('the link to Google Calendar', () => {
  const asked = (changed: Partial<CalendarEntry> = {}) => {
    const link = new URL(googleCalendarLink({ ...entry, ...changed }));
    return { where: link.origin + link.pathname, ...Object.fromEntries(link.searchParams) };
  };

  it('has the same times, name and place', () => {
    expect(asked()).toEqual({
      where: 'https://calendar.google.com/calendar/render',
      action: 'TEMPLATE',
      text: 'Raga at Dawn',
      dates: '20300115T143000Z/20300115T173000Z',
      location: 'Rang Bhavan, 12 Fort Road, Mumbai',
      details: entry.url,
    });
  });

  it('ends at its start when nobody has said an end, because Google asks for one', () => {
    for (const unsaid of [{ endsAt: null }, { endIsGuess: true }]) {
      expect(asked(unsaid)).toMatchObject({ dates: '20300115T143000Z/20300115T143000Z' });
    }
  });

  it('keeps signs in a name from becoming parts of the address', () => {
    expect(asked({ name: 'Rock & Roll = fun? #1' })).toMatchObject({
      text: 'Rock & Roll = fun? #1',
      action: 'TEMPLATE',
    });
  });
});
