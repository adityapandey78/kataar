import { describe, expect, it } from 'vitest';
import { readCommand } from '@/operator/domain/command.js';

const EVENT = '01a2ab99-28f9-7b2e-99a4-0edcb94973c4';

const GREETING = '01a2ab99-28f9-7b2e-99a4-0edcb94973c5';

describe('readCommand', () => {
  it.each([
    ['list', { name: 'list' }],
    ['approve lantern', { name: 'approve', store: 'lantern' }],
    [
      'not-yet lantern Nobody answered.',
      { name: 'not-yet', store: 'lantern', reason: 'Nobody answered.' },
    ],
    [
      `stop ${EVENT} The venue does not know it.`,
      { name: 'stop', eventId: EVENT, reason: 'The venue does not know it.' },
    ],
    [`open ${EVENT}`, { name: 'open', eventId: EVENT }],
    [`take-video ${EVENT}`, { name: 'take-video', eventId: EVENT }],
    [
      `take-greeting ${EVENT} ${GREETING}`,
      { name: 'take-greeting', eventId: EVENT, greetingId: GREETING },
    ],
    [`take-picture ${EVENT} Arjun Rao`, { name: 'take-picture', eventId: EVENT, of: 'Arjun Rao' }],
    [
      `take-picture ${EVENT} 01a2ab99-0000-7b2e-99a4-0edcb94973c4`,
      { name: 'take-picture', eventId: EVENT, of: '01a2ab99-0000-7b2e-99a4-0edcb94973c4' },
    ],
    [`move ${EVENT} treks`, { name: 'move', eventId: EVENT, type: 'treks' }],
    [`pick ${EVENT}`, { name: 'pick', eventId: EVENT }],
    [`unpick ${EVENT}`, { name: 'unpick', eventId: EVENT }],
    [
      `answer ${EVENT} nothing_found`,
      { name: 'answer', reportId: EVENT, answer: 'nothing_found', text: null },
    ],
    [
      `answer ${EVENT} corrected The date.`,
      { name: 'answer', reportId: EVENT, answer: 'corrected', text: 'The date.' },
    ],
  ])('reads "%s"', (line, command) => {
    expect(readCommand(line.split(' '))).toEqual(command);
  });

  it.each([
    ['nothing at all', ''],
    ['a word that is no command', 'remove lantern'],
    ['a decision without its reason', `stop ${EVENT}`],
    ['a "not yet" that says nothing', 'not-yet lantern'],
    ['a greeting without its event', `take-greeting ${GREETING}`],
    ['a store where an event belongs', 'stop lantern It is not real.'],
    ['two stores at once', 'approve lantern paperboat'],
    ['a picture of nobody', `take-picture ${EVENT}`],
    ['a type that is none of ours', `move ${EVENT} trekking`],
    ['an answer that is none of ours', `answer ${EVENT} fine`],
    ['a pick with something to say, which nobody would read', `pick ${EVENT} because they paid`],
    ['a reason too long to read', `stop ${EVENT} ${'x'.repeat(501)}`],
  ])('refuses %s', (_what, line) => {
    expect(readCommand(line.split(' '))).toBeNull();
  });
});
