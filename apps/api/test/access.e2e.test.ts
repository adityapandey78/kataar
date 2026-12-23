import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ORG_ROLES, type OrgRole, type Permission, ROLE_PERMISSIONS, type TeamView } from '@kataar/shared';
import { type Client, createOrganizer, createTestApp, inviteMember, type Organizer, ownerQuery, signUp, type TestApp, uniqueEmail } from '@test/support.js';

const SOME_ID = '00000000-0000-4000-8000-000000000000';

/** One request per permission. Allowed means anything but 403: these bodies are wrong or point at nothing on purpose. */
const ATTEMPTS: Record<Permission, (client: Client) => ReturnType<Client['request']>> = {
  'organization.update': (client) => client.request('POST', '/v1/auth/organization/update', { body: { data: { name: 'Renamed' } } }),
  'team.manage': (client) => client.request('GET', '/v1/team'),
  'api_key.manage': (client) => client.request('GET', '/v1/api-keys'),
  'webhook.manage': (client) => client.request('GET', '/v1/webhooks'),
  'audit.read': (client) => client.request('GET', '/v1/audit-events'),
  'catalog.write': (client) => client.request('POST', `/v1/events/${SOME_ID}/publish`),
  'sale.operate': (client) => client.request('DELETE', `/v1/holds/${SOME_ID}`),
  'order.read': (client) => client.request('GET', `/v1/checkouts/${SOME_ID}`),
  'order.refund': (client) => client.request('POST', `/v1/checkouts/${SOME_ID}/refund`),
  'payout.read': (client) => client.request('GET', '/v1/payouts'),
  'payout_account.manage': (client) => client.request('PUT', '/v1/payout-account/bank', { body: { holderName: 'Indie Nights', accountNumber: '50100012345678', ifsc: 'HDFC0001234' } }),
};

const invite = (client: Client, role: string, email = uniqueEmail('invitee')) =>
  client.request('POST', '/v1/auth/organization/invite-member', { body: { email, role } });

describe('roles and teams (e2e)', () => {
  let t: TestApp;
  let organizer: Organizer;
  const staff = new Map<OrgRole, Client>();

  beforeAll(async () => {
    t = await createTestApp();
    organizer = await createOrganizer(t);
    staff.set('owner', organizer.owner);
    for (const role of ORG_ROLES) if (role !== 'owner') staff.set(role, await inviteMember(t, organizer, role));
  });

  afterAll(() => t.app.close());

  const as = (role: OrgRole): Client => {
    const client = staff.get(role);
    if (!client) throw new Error(`No ${role}`);
    return client;
  };
  const team = async (client = organizer.owner) => (await client.request('GET', '/v1/team')).json<TeamView>();
  const openInvitation = async (role = 'finance', inviter = organizer.owner) => {
    const email = uniqueEmail('invitee');
    await invite(inviter, role, email);
    return { email, invitationId: t.mail.linkSentTo(email).pathname.split('/').pop() };
  };
  const memberId = async (role: OrgRole) => (await team()).members.find((member) => member.role === role)?.id;

  it.each(ORG_ROLES)('lets %s do exactly what the role allows', async (role) => {
    const allowed: string[] = [];
    for (const [permission, attempt] of Object.entries(ATTEMPTS)) {
      const { statusCode } = await attempt(as(role));
      expect(statusCode).toBeLessThan(500);
      if (statusCode !== 403) allowed.push(permission);
    }
    expect(allowed).toEqual(ROLE_PERMISSIONS[role]);
  });

  it.each(ORG_ROLES.filter((role) => role !== 'owner' && role !== 'admin'))('lets %s change nothing about the team', async (role) => {
    const { invitationId } = await openInvitation();
    const attempts = {
      'invite-member': { email: uniqueEmail('friend'), role: 'admin' },
      'cancel-invitation': { invitationId },
      'update-member-role': { memberId: await memberId(role), role: 'admin' },
      'remove-member': { memberIdOrEmail: await memberId('admin') },
    };
    const before = await team();
    for (const [path, body] of Object.entries(attempts)) {
      const { statusCode } = await as(role).request('POST', `/v1/auth/organization/${path}`, { body });
      expect([401, 403]).toContain(statusCode);
    }
    expect(await team()).toEqual(before);
  });

  it('asks for a sign-in before anything else', async () => {
    for (const url of ['/v1/team', '/v1/account', '/v1/audit-events']) {
      expect((await t.http.inject({ method: 'GET', url })).statusCode).toBe(401);
    }
  });

  it('shows the team and who is still to answer', async () => {
    const email = uniqueEmail('pending');
    expect((await invite(as('admin'), 'finance', email)).statusCode).toBe(200);
    const { members, invitations } = await team(as('admin'));
    expect(members.map((member) => member.role).toSorted()).toEqual([...ORG_ROLES].toSorted());
    expect(invitations.find((invitation) => invitation.email === email)).toMatchObject({ role: 'finance' });

    const id = invitations.find((invitation) => invitation.email === email)?.id;
    expect((await as('admin').request('POST', '/v1/auth/organization/cancel-invitation', { body: { invitationId: id } })).statusCode).toBe(200);
    expect((await team()).invitations.some((invitation) => invitation.email === email)).toBe(false);
  });

  it('keeps invitations to the person they were sent to', async () => {
    const { invitationId } = await openInvitation();
    const stranger = await signUp(t, uniqueEmail('stranger'), 'Stranger');
    const accepted = await stranger.request('POST', '/v1/auth/organization/accept-invitation', { body: { invitationId } });
    expect(accepted.statusCode).toBe(403);
  });

  it('hides an invitation that has run out', async () => {
    const { email, invitationId } = await openInvitation();
    await ownerQuery("update invitation set expires_at = now() - interval '1 minute' where id = $1", [invitationId]);
    expect((await team()).invitations.some((invitation) => invitation.email === email)).toBe(false);
  });

  it('ends an invitation when whoever sent it may no longer give that role', async () => {
    const accept = async ({ email, invitationId }: Awaited<ReturnType<typeof openInvitation>>) => {
      const guest = await signUp(t, email, 'Second mailbox');
      return (await guest.request('POST', '/v1/auth/organization/accept-invitation', { body: { invitationId } })).statusCode;
    };
    const email = uniqueEmail('inviter');
    const inviter = await inviteMember(t, organizer, 'owner', email);
    const [asOwner, asAdmin, afterRemoval] = [await openInvitation('owner', inviter), await openInvitation('admin', inviter), await openInvitation('admin', inviter)];
    const id = (await team()).members.find((member) => member.email === email)?.id;

    await organizer.owner.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: id, role: 'admin' } });
    expect(await accept(asOwner)).toBe(400);
    expect(await accept(asAdmin)).toBe(200);
    await organizer.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail: id } });
    expect(await accept(afterRemoval)).toBe(400);

    await organizer.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail: asAdmin.email } });
  });

  it('refuses roles it does not know, and two at once', async () => {
    for (const role of ['member', 'superuser', 'finance,admin']) expect((await invite(organizer.owner, role)).statusCode).toBe(400);
    const update = await organizer.owner.request('POST', '/v1/auth/organization/update-member-role', {
      body: { memberId: await memberId('finance'), role: ['finance', 'admin'] },
    });
    expect(update.statusCode).toBe(400);
  });

  it('lets only an owner make, change or remove an owner', async () => {
    const ownerId = await memberId('owner');
    const admin = as('admin');
    expect((await invite(admin, 'owner')).statusCode).toBe(403);
    expect((await admin.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: ownerId, role: 'support' } })).statusCode).toBe(403);
    expect((await admin.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: await memberId('admin'), role: 'owner' } })).statusCode).toBe(403);
    expect((await admin.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail: ownerId } })).statusCode).toBe(400);

    const email = uniqueEmail('second-owner');
    await inviteMember(t, organizer, 'admin', email);
    const id = (await team()).members.find((member) => member.email === email)?.id;
    expect((await organizer.owner.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: id, role: 'owner' } })).statusCode).toBe(200);
    expect((await organizer.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail: id } })).statusCode).toBe(200);
    // The last owner cannot leave the organization without one, nor step down.
    expect((await organizer.owner.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: ownerId, role: 'admin' } })).statusCode).toBe(400);
    expect((await organizer.owner.request('POST', '/v1/auth/organization/leave', { body: { organizationId: organizer.orgId } })).statusCode).toBe(400);
  });

  it("does not let an owner touch another organization's members", async () => {
    const other = await createOrganizer(t, 'other');
    const memberIdOrEmail = await memberId('finance');
    const removed = await other.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail } });
    expect(removed.statusCode).toBe(400);
    const switched = await other.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail, organizationId: organizer.orgId } });
    expect(switched.statusCode).toBe(400);
    const { invitationId, email } = await openInvitation();
    expect((await other.owner.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: memberIdOrEmail, role: 'support' } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await other.owner.request('POST', '/v1/auth/organization/cancel-invitation', { body: { invitationId } })).statusCode).toBeGreaterThanOrEqual(400);
    const theirs = await team(other.owner);
    expect(theirs).toMatchObject({ members: [{ role: 'owner' }], invitations: [] });
    expect((await team()).invitations.some((invitation) => invitation.email === email)).toBe(true);
    expect(await memberId('finance')).toBe(memberIdOrEmail);
  });

  it('applies a new role to the next request, ends access on removal, and records who did it', async () => {
    const email = uniqueEmail('leaver');
    const leaver = await inviteMember(t, organizer, 'gate_staff', email);
    const { principal: ownerPrincipal } = (await organizer.owner.request('GET', '/v1/me')).json<{ principal: { userId: string } }>();
    const id = (await team()).members.find((member) => member.email === email)?.id;

    await organizer.owner.request('POST', '/v1/auth/organization/update-member-role', { body: { memberId: id, role: 'admin' } });
    expect((await leaver.request('GET', '/v1/team')).statusCode).toBe(200);
    await organizer.owner.request('POST', '/v1/auth/organization/remove-member', { body: { memberIdOrEmail: id } });
    expect((await leaver.request('GET', '/v1/team')).statusCode).toBe(403);

    const events = await ownerQuery<{ action: string; actor_id: string | null; metadata: object }>(
      "select action, actor_id, metadata from audit_events where target_id = $1 order by created_at",
      [id],
    );
    const { user } = (await leaver.request('GET', '/v1/account')).json<{ user: { id: string } }>();
    expect(events).toMatchObject([
      { action: 'member.added', actor_id: user.id, metadata: { role: 'gate_staff' } },
      { action: 'member.role_updated', actor_id: ownerPrincipal.userId, metadata: { from: 'gate_staff', to: 'admin' } },
      { action: 'member.removed', actor_id: ownerPrincipal.userId },
    ]);
  });

  it('records who left', async () => {
    const email = uniqueEmail('goer');
    const goer = await inviteMember(t, organizer, 'support', email);
    const id = (await team()).members.find((member) => member.email === email)?.id;
    const { user } = (await goer.request('GET', '/v1/account')).json<{ user: { id: string } }>();
    expect((await goer.request('POST', '/v1/auth/organization/leave', { body: { organizationId: organizer.orgId } })).statusCode).toBe(200);
    expect(await ownerQuery("select actor_id from audit_events where target_id = $1 and action = 'member.removed'", [id])).toEqual([{ actor_id: user.id }]);
  });

  it('refuses someone whose stored role no longer exists', async () => {
    const email = uniqueEmail('legacy');
    const legacy = await inviteMember(t, organizer, 'support', email);
    await ownerQuery('update member set role = $1 where user_id = (select id from "user" where email = $2)', ['member', email]);
    expect((await legacy.request('GET', '/v1/me')).statusCode).toBe(403);
  });
});
