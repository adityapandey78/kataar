import { describe, expect, it } from 'vitest';
import { ApiError } from '@/common/services/api';
import { moveQuestionText, moveProblem, moveErrorText } from '@/modules/shows/helpers/move-text';

const questionFor = (people: number, passHolders = 0, atTheDoor = 0) =>
  moveQuestionText(
    { people, passHolders, outside: { count: atTheDoor } },
    'Fri 1 Feb, 8:00 pm',
    'Fri 8 Feb, 8:00 pm',
    false,
  );
const NOBODY = { people: 0, passHolders: 0, outside: { count: 0 } };

describe('the question before an event is moved', () => {
  it('says from when to when, and how many people are written to', () => {
    expect(questionFor(1312)).toMatch(
      /^From Fri 1 Feb, 8:00 pm to Fri 8 Feb, 8:00 pm\. We write to 1,312 buyers with tickets at once/,
    );
    expect(questionFor(1)).toContain('We write to 1 buyer with tickets at once');
    expect(questionFor(3, 2)).toContain(
      'We write to 3 buyers with tickets and 2 buyers with a pass at once',
    );
  });

  it('says that tickets can be given back only where somebody has one', () => {
    expect(questionFor(3)).toContain(
      'For 7 days, or until it starts, those with tickets can give them back for the full price.',
    );
    expect(questionFor(0, 2)).not.toContain('full price');
    expect(questionFor(0)).toMatch(/There is nobody we can write to\.$/);
  });

  it('says that batches keep their times, where there are some to come', () => {
    expect(moveQuestionText(NOBODY, 'Fri', 'Sat', true)).toMatch(
      /Batches open and end when they were to\.$/,
    );
    expect(moveQuestionText(NOBODY, 'Fri', 'Sat', false)).not.toContain('Batches');
  });

  it('never keeps quiet about those at the box office, whom we may not reach', () => {
    for (const people of [0, 3]) {
      expect(questionFor(people, 0, 2)).toContain(
        'those who left no address there hear of it only from you.',
      );
    }
    expect(questionFor(3)).not.toContain('box office');
  });
});

describe('why an event cannot move', () => {
  const now = Date.parse('2030-01-01T12:00:00.000Z');
  const why = (from: string, to: string) =>
    moveProblem(`2030-01-${from}:00.000Z`, `2030-01-${to}:00.000Z`, now);

  it('is that its buyers would hear too late of an earlier start, and never of a later one', () => {
    expect(why('09T14:30', '02T11:59')).toContain('24 hours');
    expect(why('09T14:30', '02T12:00')).toBeNull();
    expect(why('01T13:00', '01T15:00')).toBeNull();
    expect(why('09T14:30', '09T14:30')).toMatch(/^It starts then already/);
  });

  it('says when it can be moved again', () => {
    expect(
      moveErrorText(
        new ApiError(409, 'event.moved_too_often', 'Later.', {
          againAt: '2030-01-02T06:30:00.000Z',
        }),
        'Asia/Kolkata',
      ),
    ).toMatch(/You can move it again on Wed 2 Jan.*12 noon\.$/);
    expect(
      moveErrorText(new ApiError(409, 'event.stopped', 'Kataar has stopped it.'), 'Asia/Kolkata'),
    ).toBe('Kataar has stopped it.');
  });
});
