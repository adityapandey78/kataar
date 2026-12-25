import { AUTH_ERROR } from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { undo } from '@/common/helpers/toast';
import { ApiError, isUnanswered } from '@/common/services/api';
import type { Message, Says } from '@/common/types/helpers';
import { ROLE_OVERTAKEN } from '@/modules/team/constants/team';
import { Overtaken } from '@/modules/team/services/team-api';
import type { RoleChange } from '@/modules/team/types/services';

/** The invited person reads other words for an invitation that is over. */
export const explainTeam = (error: unknown, person?: string): string =>
  error instanceof ApiError && error.code === AUTH_ERROR.INVITATION_NOT_FOUND
    ? 'This invitation was already answered or cancelled.'
    : explainAuth(error, person);

export const invited = (email: string): Says => ({
  done: {
    words: `Invited: ${email}`,
    spoken: `The invitation is on its way to ${email}. It works for 2 days.`,
  },
  failed: `Not invited: ${email}`,
  unsure: {
    words: `We could not tell if it was sent: ${email}`,
    reason: `We could not tell whether the invitation was sent. Load the page again: if ${email} is in the list, it was.`,
  },
});

export const invitedAgain = (email: string): Says => ({
  done: {
    words: `Sent again: ${email}`,
    spoken: `The invitation is on its way to ${email} again. It works for 2 more days.`,
  },
  failed: `Not sent again: ${email}`,
});

export const invitationCancelled = (email: string): Says => ({
  done: {
    words: `Invitation cancelled: ${email}`,
    spoken: `The invitation for ${email} is cancelled. Its link no longer works.`,
    mark: SIGN.MAIL,
  },
  failed: { words: `The invitation is still open: ${email}`, mark: SIGN.ALERT },
});

export const memberRemoved = (name: string, organization: string): Says => ({
  done: {
    words: `Removed from the team: ${name}`,
    spoken: `${name} is removed from the team, and can no longer open ${organization}.`,
    mark: SIGN.PERSON,
  },
  failed: { words: `Still on the team: ${name}`, mark: SIGN.ALERT },
});

export const roleSays = (change: RoleChange, putBack: () => Promise<void>): Says => {
  const { name, from, to } = change;
  const old = ROLES[from].name;
  return {
    done: {
      words: `Role changed to ${ROLES[to].name}: ${name}`,
      spoken: `${name} is now ${ROLES[to].name}, and was ${old}. Undo is at the top of the page.`,
      way: undo({
        meanwhile: 'Changing it back',
        run: async () => {
          await putBack();
          return { words: `Role changed back to ${old}: ${name}` };
        },
        refused: (error) => notUndone(error, change),
      }),
    },
    failed: `Still ${old}: ${name}`,
  };
};

const notUndone = (error: unknown, { name, to }: RoleChange): Message => {
  // It may be read on any page
  const way = { words: 'Open Team', go: ROUTE.TEAM };
  if (error instanceof Overtaken) {
    switch (error.by) {
      case ROLE_OVERTAKEN.ELSEWHERE:
        return {
          words: 'Not undone. Another account or organization is open now.',
          way: { words: 'Load the page again', go: () => window.location.reload() },
        };
      case ROLE_OVERTAKEN.GONE:
        return { words: `Not undone. No longer on the team: ${name}`, way };
      default:
        return { words: `Not undone. The role is now ${ROLES[error.by].name}: ${name}`, way };
    }
  }
  if (isUnanswered(error)) {
    return { words: 'We could not tell whether it was undone.', way };
  }
  return { words: `Not undone. The role is still ${ROLES[to].name}: ${name}`, way };
};
