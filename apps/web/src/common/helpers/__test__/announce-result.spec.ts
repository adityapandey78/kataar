import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceDone, announceFailed, reasonFor } from '@/common/helpers/announce-result';
import { playSound } from '@/common/helpers/sound';
import { getToasts, forgetToasts, toastFailed } from '@/common/helpers/toast';
import { ApiError, messageOf, NetworkError } from '@/common/services/api';
import type { ActionMessages } from '@/common/types/helpers';

vi.mock('@/common/helpers/sound');

const SAYS: ActionMessages<number> = {
  success: (kept) => ({ text: `Held: ${kept} tickets`, icon: 'safe' }),
  failure: 'Nothing is held yet',
};
const about = {};
const said = () => getToasts().map(({ tone, text, icon }) => ({ tone, text, icon }));

afterEach(forgetToasts);

describe('what is said after an operation', () => {
  it('says what it did, from the answer', () => {
    announceDone(about, SAYS, 2);
    expect(said()).toEqual([{ tone: 'done', text: 'Held: 2 tickets', icon: 'safe' }]);
  });

  it('says what is true now when it was refused', () => {
    announceFailed(about, SAYS, new ApiError(409, 'hold.seat_taken', 'Someone took it.'));
    expect(said()).toEqual([{ tone: 'failed', text: 'Nothing is held yet', icon: undefined }]);
  });

  it('has a sound only for what was waited for, and never when it failed', () => {
    const says: ActionMessages = { success: { text: 'Held', sound: 'hold' }, failure: 'Not held' };
    announceFailed(about, says, new ApiError(409, 'x', ''));
    announceDone(about, SAYS, 2);
    expect(playSound).not.toHaveBeenCalled();
    announceDone(about, says, undefined);
    expect(playSound).toHaveBeenCalledExactlyOnceWith('hold');
  });

  it('claims neither when no answer came, or the server broke', () => {
    for (const error of [
      new NetworkError(true),
      new ApiError(500, null, ''),
      new ApiError(0, null, ''),
    ]) {
      announceFailed(about, SAYS, error);
      expect(said()).toEqual([
        { tone: 'failed', text: 'We could not tell whether it worked', icon: undefined },
      ]);
    }
    const unsure = {
      text: 'We could not tell if your tickets are held',
      reason: 'Press Hold tickets again.',
    };
    announceFailed(about, { ...SAYS, unknownOutcome: unsure }, new NetworkError(true));
    expect(said()[0]!.text).toBe(unsure.text);
    expect(reasonFor(new NetworkError(true), { ...SAYS, unknownOutcome: unsure }, messageOf)).toBe(
      unsure.reason,
    );
    expect(
      reasonFor(new ApiError(409, 'x', 'Taken.'), { ...SAYS, unknownOutcome: unsure }, messageOf),
    ).toBe('Taken.');
  });

  it('takes back what failed once the same has worked, also when it was tried on another page', () => {
    const unsure = {
      text: 'We could not tell if your tickets are held',
      reason: 'Press Hold tickets again.',
    };
    for (const error of [
      new ApiError(409, 'hold.seat_taken', 'Someone took it.'),
      new NetworkError(true),
    ]) {
      announceFailed({}, { ...SAYS, unknownOutcome: unsure }, error);
      toastFailed('Not saved: your name');
      announceDone({}, { ...SAYS, unknownOutcome: unsure }, 2);
      expect(said().map(({ text }) => text)).toEqual(['Held: 2 tickets', 'Not saved: your name']);
      forgetToasts();
    }
  });

  it('keeps what failed for one person when the same button works for another', () => {
    const remove = (name: string): ActionMessages => ({
      success: `Removed: ${name}`,
      failure: `Still on the team: ${name}`,
    });
    announceFailed(about, remove('Farah'), new ApiError(409, 'x', ''));
    announceDone(about, remove('Joseph'), undefined);
    expect(said().map(({ text }) => text)).toEqual(['Removed: Joseph', 'Still on the team: Farah']);
  });

  it('says only the last thing about one operation, whichever way it went before', () => {
    const says: ActionMessages = {
      success: 'Saved',
      failure: 'Not saved',
      unknownOutcome: { text: 'We could not tell', reason: '' },
    };
    announceFailed({}, says, new NetworkError(true));
    announceFailed({}, says, new ApiError(409, 'x', ''));
    expect(said().map(({ text }) => text)).toEqual(['Not saved']);
    // Words that depend on the refusal cannot be found again, so here the operation itself is what counts
    const depending: ActionMessages = {
      success: 'Held',
      failure: ({ code }) => `Refused: ${code}`,
    };
    announceFailed(about, depending, new ApiError(409, 'a', ''));
    announceFailed(about, depending, new ApiError(409, 'b', ''));
    expect(said().map(({ text }) => text)).toEqual(['Refused: b', 'Not saved']);
    announceDone(about, depending, undefined);
    expect(said().map(({ text }) => text)).toEqual(['Held', 'Not saved']);
  });

  it('is silent about a typing mistake or a change of mind, which the field answers', () => {
    for (const code of ['INVALID_OTP', 'INVALID_PASSWORD', 'AUTH_CANCELLED']) {
      announceFailed(about, SAYS, new ApiError(400, code, ''));
    }
    expect(said()).toEqual([]);
  });
});
