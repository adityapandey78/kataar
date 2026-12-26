import { describe, expect, it } from 'vitest';
import { runningEventsPosition } from '@/modules/discover/domain/running.js';

const now = new Date('2027-01-15T10:00:00Z'); // half past three on Friday in India

describe('where an event stands that runs already', () => {
  it('is at the end of today in India', () => {
    expect(runningEventsPosition(undefined, now)).toEqual({
      startedBefore: now,
      standAt: new Date('2027-01-15T18:29:59.999Z'),
    });
    const lateEvening = new Date('2027-01-15T19:00:00Z'); // already Saturday there
    expect(runningEventsPosition(undefined, lateEvening).standAt).toEqual(
      new Date('2027-01-16T18:29:59.999Z'),
    );
  });

  it('is at the end of the first day asked for', () => {
    const saturday = new Date('2027-01-15T18:30:00Z');
    expect(runningEventsPosition(saturday, now)).toEqual({
      startedBefore: saturday,
      standAt: new Date('2027-01-16T18:29:59.999Z'),
    });
  });

  it('is at the end of today when the period has begun', () => {
    expect(runningEventsPosition(new Date('2027-01-14T18:30:00Z'), now)).toEqual({
      startedBefore: now,
      standAt: new Date('2027-01-15T18:29:59.999Z'),
    });
  });
});
