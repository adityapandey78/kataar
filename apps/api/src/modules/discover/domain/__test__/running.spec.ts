import { describe, expect, it } from 'vitest';
import { whereRunningStands } from '@/modules/discover/domain/running.js';

const now = new Date('2027-01-15T10:00:00Z'); // half past three on Friday in India

describe('where an event stands that runs already', () => {
  it('is at the end of today in India', () => {
    expect(whereRunningStands(undefined, now)).toEqual({
      since: now,
      at: new Date('2027-01-15T18:29:59.999Z'),
    });
    const lateEvening = new Date('2027-01-15T19:00:00Z'); // already Saturday there
    expect(whereRunningStands(undefined, lateEvening).at).toEqual(
      new Date('2027-01-16T18:29:59.999Z'),
    );
  });

  it('is at the end of the first day asked for', () => {
    const saturday = new Date('2027-01-15T18:30:00Z');
    expect(whereRunningStands(saturday, now)).toEqual({
      since: saturday,
      at: new Date('2027-01-16T18:29:59.999Z'),
    });
  });

  it('is at the end of today when the period has begun', () => {
    expect(whereRunningStands(new Date('2027-01-14T18:30:00Z'), now)).toEqual({
      since: now,
      at: new Date('2027-01-15T18:29:59.999Z'),
    });
  });
});
