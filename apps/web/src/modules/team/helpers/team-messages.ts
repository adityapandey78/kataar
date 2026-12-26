import { AUTH_ERROR } from '@kataar/shared';
import { SIGN } from '@/common/constants/moods';
import { ROLES } from '@/common/constants/roles';
import { ROUTE } from '@/common/constants/routes';
import { explainAuth } from '@/common/helpers/auth-message';
import { undoAction } from '@/common/helpers/toast';
import { isOutcomeUnknown, codeOf } from '@/common/services/api';
import type { ToastContent, ActionMessages } from '@/common/types/helpers';
import { ROLE_CONFLICT } from '@/modules/team/constants/team';
import { RoleChangedElsewhereError } from '@/modules/team/services/team-api';
import type { RoleChange } from '@/modules/team/types/services';

/** The invited person reads other words for an invitation that is over. */
export const explainTeamError = (error: unknown, person?: string): string =>
  codeOf(error) === AUTH_ERROR.INVITATION_NOT_FOUND
    ? 'This invitation was already answered or cancelled.'
    : explainAuth(error, person);

export const invitationSent = (email: string): ActionMessages => ({
  success: {
    text: `Invited: ${email}`,
    screenReaderText: `The invitation is on its way to ${email}. It works for 2 days.`,
  },
  failure: `Not invited: ${email}`,
  unknownOutcome: {
    text: `We could not tell if it was sent: ${email}`,
    reason: `We could not tell whether the invitation was sent. Load the page again: if ${email} is in the list, it was.`,
  },
});

export const invitationSentAgain = (email: string): ActionMessages => ({
  success: {
    text: `Sent again: ${email}`,
    screenReaderText: `The invitation is on its way to ${email} again. It works for 2 more days.`,
  },
  failure: `Not sent again: ${email}`,
});

export const invitationCancelled = (email: string): ActionMessages => ({
  success: {
    text: `Invitation cancelled: ${email}`,
    screenReaderText: `The invitation for ${email} is cancelled. Its link no longer works.`,
    icon: SIGN.MAIL,
  },
  failure: { text: `The invitation is still open: ${email}`, icon: SIGN.ALERT },
});

export const memberRemoved = (name: string, organization: string): ActionMessages => ({
  success: {
    text: `Removed from the team: ${name}`,
    screenReaderText: `${name} is removed from the team, and can no longer open ${organization}.`,
    icon: SIGN.PERSON,
  },
  failure: { text: `Still on the team: ${name}`, icon: SIGN.ALERT },
});

export const roleMessages = (change: RoleChange, putBack: () => Promise<void>): ActionMessages => {
  const { name, from, to } = change;
  const oldRole = ROLES[from].name;
  return {
    success: {
      text: `Role changed to ${ROLES[to].name}: ${name}`,
      screenReaderText: `${name} is now ${ROLES[to].name}, and was ${oldRole}. Undo is at the top of the page.`,
      action: undoAction({
        progressText: 'Changing it back',
        undo: async () => {
          await putBack();
          return { text: `Role changed back to ${oldRole}: ${name}` };
        },
        failure: (error) => describeUndoFailure(error, change),
      }),
    },
    failure: `Still ${oldRole}: ${name}`,
  };
};

const describeUndoFailure = (error: unknown, { name, to }: RoleChange): ToastContent => {
  // It may be read on any page
  const action = { label: 'Open Team', target: ROUTE.TEAM };
  if (error instanceof RoleChangedElsewhereError) {
    switch (error.by) {
      case ROLE_CONFLICT.ELSEWHERE:
        return {
          text: 'Not undone. Another account or organization is open now.',
          action: { label: 'Load the page again', target: () => window.location.reload() },
        };
      case ROLE_CONFLICT.GONE:
        return { text: `Not undone. No longer on the team: ${name}`, action };
      default:
        return { text: `Not undone. The role is now ${ROLES[error.by].name}: ${name}`, action };
    }
  }
  if (isOutcomeUnknown(error)) {
    return { text: 'We could not tell whether it was undone.', action };
  }
  return { text: `Not undone. The role is still ${ROLES[to].name}: ${name}`, action };
};
