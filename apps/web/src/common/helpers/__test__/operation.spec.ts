import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceDone, announceFailed, reasonFor } from '@/common/helpers/operation';
import { play } from '@/common/helpers/sound';
import { allToasts, forgetToasts, toastFailed } from '@/common/helpers/toast';
import { ApiError, messageOf, NoAnswer } from '@/common/services/api';
import type { Says } from '@/common/types/helpers';

vi.mock('@/common/helpers/sound');

const SAYS: Says<number> = {
  done: (kept) => ({ words: `Held: ${kept} tickets`, mark: 'safe' }),
  failed: 'Nothing is held yet',
};
const about = {};
const said = () => allToasts().map(({ tone, words, mark }) => ({ tone, words, mark }));

afterEach(forgetToasts);

describe('what is said after an operation', () => {
  it('says what it did, from the answer', () => {
    announceDone(about, SAYS, 2);
    expect(said()).toEqual([{ tone: 'done', words: 'Held: 2 tickets', mark: 'safe' }]);
  });

  it('says what is true now when it was refused', () => {
    announceFailed(about, SAYS, new ApiError(409, 'hold.seat_taken', 'Someone took it.'));
    expect(said()).toEqual([{ tone: 'failed', words: 'Nothing is held yet', mark: undefined }]);
  });

  it('has a sound only for what was waited for, and never when it failed', () => {
    const says: Says = { done: { words: 'Held', sound: 'hold' }, failed: 'Not held' };
    announceFailed(about, says, new ApiError(409, 'x', ''));
    announceDone(about, SAYS, 2);
    expect(play).not.toHaveBeenCalled();
    announceDone(about, says, undefined);
    expect(play).toHaveBeenCalledExactlyOnceWith('hold');
  });

  it('claims neither when no answer came, or the server broke', () => {
    for (const error of [
      new NoAnswer(true),
      new ApiError(500, null, ''),
      new ApiError(0, null, ''),
    ]) {
      announceFailed(about, SAYS, error);
      expect(said()).toEqual([
        { tone: 'failed', words: 'We could not tell whether it worked', mark: undefined },
      ]);
    }
    const unsure = {
      words: 'We could not tell if your tickets are held',
      reason: 'Press Hold tickets again.',
    };
    announceFailed(about, { ...SAYS, unsure }, new NoAnswer(true));
    expect(said()[0]!.words).toBe(unsure.words);
    expect(reasonFor(new NoAnswer(true), { ...SAYS, unsure }, messageOf)).toBe(unsure.reason);
    expect(reasonFor(new ApiError(409, 'x', 'Taken.'), { ...SAYS, unsure }, messageOf)).toBe(
      'Taken.',
    );
  });

  it('takes back what failed once the same has worked, also when it was tried on another page', () => {
    const unsure = {
      words: 'We could not tell if your tickets are held',
      reason: 'Press Hold tickets again.',
    };
    for (const error of [
      new ApiError(409, 'hold.seat_taken', 'Someone took it.'),
      new NoAnswer(true),
    ]) {
      announceFailed({}, { ...SAYS, unsure }, error);
      toastFailed('Not saved: your name');
      announceDone({}, { ...SAYS, unsure }, 2);
      expect(said().map(({ words }) => words)).toEqual(['Held: 2 tickets', 'Not saved: your name']);
      forgetToasts();
    }
  });

  it('keeps what failed for one person when the same button works for another', () => {
    const remove = (name: string): Says => ({
      done: `Removed: ${name}`,
      failed: `Still on the team: ${name}`,
    });
    announceFailed(about, remove('Farah'), new ApiError(409, 'x', ''));
    announceDone(about, remove('Joseph'), undefined);
    expect(said().map(({ words }) => words)).toEqual([
      'Removed: Joseph',
      'Still on the team: Farah',
    ]);
  });

  it('says only the last thing about one operation, whichever way it went before', () => {
    const says: Says = {
      done: 'Saved',
      failed: 'Not saved',
      unsure: { words: 'We could not tell', reason: '' },
    };
    announceFailed({}, says, new NoAnswer(true));
    announceFailed({}, says, new ApiError(409, 'x', ''));
    expect(said().map(({ words }) => words)).toEqual(['Not saved']);
    // Words that depend on the refusal cannot be found again, so here the operation itself is what counts
    const depending: Says = { done: 'Held', failed: ({ code }) => `Refused: ${code}` };
    announceFailed(about, depending, new ApiError(409, 'a', ''));
    announceFailed(about, depending, new ApiError(409, 'b', ''));
    expect(said().map(({ words }) => words)).toEqual(['Refused: b', 'Not saved']);
    announceDone(about, depending, undefined);
    expect(said().map(({ words }) => words)).toEqual(['Held', 'Not saved']);
  });

  it('is silent about a typing mistake or a change of mind, which the field answers', () => {
    for (const code of ['INVALID_OTP', 'INVALID_PASSWORD', 'AUTH_CANCELLED']) {
      announceFailed(about, SAYS, new ApiError(400, code, ''));
    }
    expect(said()).toEqual([]);
  });
});
