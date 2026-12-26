import { CHECK_REQUIRED, type CheckNeeded } from '@kataar/shared';
import { ApiError } from '@/common/services/api';

export const withBotCheck = async <Answer>(
  send: (check?: string) => Promise<Answer>,
  solve: (needed: CheckNeeded) => Promise<string>,
): Promise<Answer> => {
  try {
    return await send();
  } catch (failure) {
    if (!(failure instanceof ApiError) || failure.code !== CHECK_REQUIRED) {
      throw failure;
    }
    return send(await solve(failure.details as unknown as CheckNeeded));
  }
};

/** Why there is no solved check, in the shape of the API's own answers, since the page says it in the same place. */
const unsolvedError = (message: string) => () => new ApiError(422, null, message);
export const checkFailedError = unsolvedError('The check did not work. Try again.');
export const checkCancelledError = unsolvedError(
  'The check comes first. Press the button again when you are ready.',
);
export const checkBlockedError = unsolvedError(
  'The check could not load. Turn off your ad blocker for this page, or try another browser.',
);
