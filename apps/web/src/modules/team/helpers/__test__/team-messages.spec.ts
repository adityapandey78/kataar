import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceDone } from '@/common/helpers/announce-result';
import { getToasts, forgetToasts } from '@/common/helpers/toast';
import { ApiError } from '@/common/services/api';
import type { Toast } from '@/common/types/helpers';
import type { Account } from '@/common/types/services';
import { explainTeamError, roleMessages } from '@/modules/team/helpers/team-messages';
import { undoRole } from '@/modules/team/services/team-api';

const CHANGE = { id: 'm1', name: 'Farah Khan', from: 'support', to: 'admin' } as const;
const ME = { user: { id: 'u1' }, active: { id: 'o1' } } as Account;

/** The role was changed. Then this is what the API finds when Undo is pressed. */
const pressUndo = async ({
  account = ME,
  members = [{ id: 'm1', role: 'admin' }],
  change = Response.json({}),
}: {
  account?: object;
  members?: object[];
  change?: Response;
}) => {
  const asked = vi.fn<(request: Request) => Promise<Response>>(async ({ url }) => {
    if (url.endsWith('/v1/account')) {
      return Response.json(account);
    }
    return url.endsWith('/v1/team') ? Response.json({ members, invitations: [] }) : change;
  });
  vi.stubGlobal('fetch', asked);
  announceDone(
    {},
    roleMessages(CHANGE, () => undoRole(CHANGE, ME)),
    undefined,
  );
  const slip = getToasts()[0]!;
  expect(slip.text).toBe('Role changed to Admin: Farah Khan');
  (slip.action!.target as (slip: Toast) => void)(slip);
  expect(getToasts()[0]).toMatchObject({ tone: 'busy', text: 'Changing it back' });
  await vi.waitFor(() => expect(getToasts()[0]!.tone).not.toBe('busy'));
  const { tone, text } = getToasts()[0]!;
  return {
    tone,
    text,
    changed: await Promise.all(
      asked.mock.calls
        .filter(([{ url }]) => url.endsWith('/update-member-role'))
        .map(([request]) => request.json()),
    ),
  };
};

afterEach(() => {
  forgetToasts();
  vi.unstubAllGlobals();
});

describe('taking back a change of role', () => {
  it('gives the old role back', async () => {
    expect(await pressUndo({})).toEqual({
      tone: 'done',
      text: 'Role changed back to Support: Farah Khan',
      changed: [{ memberId: 'm1', role: 'support' }],
    });
  });

  it('leaves alone what somebody else has changed since, and says what is true now', async () => {
    expect(await pressUndo({ members: [{ id: 'm1', role: 'finance' }] })).toEqual({
      tone: 'failed',
      text: 'Not undone. The role is now Finance: Farah Khan',
      changed: [],
    });
    expect(await pressUndo({ members: [] })).toEqual({
      tone: 'failed',
      text: 'Not undone. No longer on the team: Farah Khan',
      changed: [],
    });
  });

  it('does nothing in the name of another account or organization', async () => {
    for (const account of [
      { ...ME, user: { id: 'u2' } },
      { ...ME, active: { id: 'o2' } },
    ]) {
      expect(await pressUndo({ account })).toEqual({
        tone: 'failed',
        text: 'Not undone. Another account or organization is open now.',
        changed: [],
      });
    }
  });

  it('tells a no from no answer', async () => {
    expect(
      await pressUndo({
        change: Response.json(
          { code: 'YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER' },
          { status: 403 },
        ),
      }),
    ).toMatchObject({ tone: 'failed', text: 'Not undone. The role is still Admin: Farah Khan' });
    expect(await pressUndo({ change: Response.json(null, { status: 502 }) })).toMatchObject({
      tone: 'failed',
      text: 'We could not tell whether it was undone.',
    });
  });
});

it('tells the team, and not the invited person, that an invitation is over', () => {
  expect(explainTeamError(new ApiError(400, 'INVITATION_NOT_FOUND', 'Invitation not found'))).toBe(
    'This invitation was already answered or cancelled.',
  );
  expect(
    explainTeamError(new ApiError(403, 'INVITATION_LIMIT_REACHED', 'Invitation limit reached')),
  ).toBe('100 invitations are waiting for an answer. Cancel one first.');
});
