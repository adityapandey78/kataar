import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Client,
  createTestApp,
  PASSWORD,
  signUpVerified,
  type TestApp,
  uniqueEmail,
} from '@test/support.js';

interface AuditEvent {
  orgId: string;
  action: string;
}

async function createOrg(owner: Client, name: string): Promise<string> {
  const slug = `${name.toLowerCase().replaceAll(' ', '-')}-${Date.now()}`;
  const res = await owner.request('POST', '/v1/auth/organization/create', { body: { name, slug } });
  expect(res.statusCode).toBe(200);
  return res.json<{ id: string }>().id;
}

async function createKey(owner: Client): Promise<{ id: string; key: string }> {
  const res = await owner.request('POST', '/v1/api-keys', { body: { name: 'ci' } });
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe('identity, organizations and API keys (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.app.close());

  const withKey = (key: string, url: string) =>
    t.http.inject({ method: 'GET', url, headers: { authorization: `Bearer ${key}` } });

  it('takes an organizer from sign-up to a working API key, with an audit trail', async () => {
    const owner = await signUpVerified(t, uniqueEmail('owner'), 'Asha Rao');
    const orgId = await createOrg(owner, 'Rang Concerts');

    const me = await owner.request('GET', '/v1/me');
    expect(me.json()).toMatchObject({
      principal: { kind: 'user', orgId, role: 'owner' },
      organization: { id: orgId, name: 'Rang Concerts' },
    });

    const { id, key } = await createKey(owner);
    expect(key).toMatch(/^kt_/);
    expect((await withKey(key, '/v1/me')).json()).toMatchObject({ principal: { kind: 'api_key', keyId: id, orgId } });

    const listed = await owner.request('GET', '/v1/api-keys');
    expect(listed.json<{ data: { id: string }[] }>().data.map((k) => k.id)).toEqual([id]);
    expect(listed.body).not.toContain(key);

    const audit = (await withKey(key, '/v1/audit-events')).json<{ data: AuditEvent[] }>().data;
    expect(audit.map((e) => e.action)).toEqual(
      expect.arrayContaining(['organization.created', 'member.added', 'api_key.created']),
    );

    expect((await owner.request('DELETE', `/v1/api-keys/${id}`)).statusCode).toBe(204);
    expect((await withKey(key, '/v1/me')).statusCode).toBe(401);
  });

  it('keeps organizations apart', async () => {
    const ownerA = await signUpVerified(t, uniqueEmail('a'), 'Owner A');
    const orgA = await createOrg(ownerA, 'Org A');
    const keyA = await createKey(ownerA);

    const ownerB = await signUpVerified(t, uniqueEmail('b'), 'Owner B');
    const orgB = await createOrg(ownerB, 'Org B');
    const keyB = await createKey(ownerB);

    const seenByB = (await withKey(keyB.key, '/v1/audit-events')).json<{ data: AuditEvent[] }>().data;
    expect(seenByB.length).toBeGreaterThan(0);
    expect(seenByB.every((e) => e.orgId === orgB)).toBe(true);

    const keysSeenByB = (await ownerB.request('GET', '/v1/api-keys')).json<{ data: { id: string }[] }>().data;
    expect(keysSeenByB.map((k) => k.id)).toEqual([keyB.id]);

    // B cannot revoke A's key or switch into A's org.
    expect((await ownerB.request('DELETE', `/v1/api-keys/${keyA.id}`)).statusCode).toBe(404);
    const switchToA = await ownerB.request('POST', '/v1/auth/organization/set-active', { body: { organizationId: orgA } });
    expect(switchToA.statusCode).toBe(403);
    await ownerB.request('POST', '/v1/auth/organization/set-active', { body: { organizationId: orgB } });
    expect((await ownerB.request('GET', '/v1/me')).json()).toMatchObject({ principal: { orgId: orgB } });
    expect((await withKey(keyA.key, '/v1/me')).json()).toMatchObject({ principal: { orgId: orgA } });
  });

  it('lets only owners and admins manage API keys', async () => {
    const owner = await signUpVerified(t, uniqueEmail('owner'), 'Owner');
    await createOrg(owner, 'Team Org');
    const memberEmail = uniqueEmail('member');

    const invite = await owner.request('POST', '/v1/auth/organization/invite-member', {
      body: { email: memberEmail, role: 'member' },
    });
    expect(invite.statusCode).toBe(200);
    const invitationId = t.mail.linkSentTo(memberEmail).pathname.split('/').pop() ?? '';

    const member = await signUpVerified(t, memberEmail, 'Member');
    const accepted = await member.request('POST', '/v1/auth/organization/accept-invitation', { body: { invitationId } });
    expect(accepted.statusCode).toBe(200);

    expect((await member.request('GET', '/v1/me')).json()).toMatchObject({ principal: { role: 'member' } });
    expect((await member.request('POST', '/v1/api-keys', { body: { name: 'sneaky' } })).statusCode).toBe(403);

    const { key } = await createKey(owner);
    const keyMakingKey = await t.http.inject({
      method: 'POST',
      url: '/v1/api-keys',
      payload: { name: 'nested' },
      headers: { authorization: `Bearer ${key}` },
    });
    expect(keyMakingKey.statusCode).toBe(403);
  });

  it('refuses unverified, unauthenticated and malformed requests', async () => {
    const email = uniqueEmail('unverified');
    const client = new Client(t.http);
    await client.request('POST', '/v1/auth/sign-up/email', { body: { email, password: PASSWORD, name: 'Nope' } });
    const signIn = await client.request('POST', '/v1/auth/sign-in/email', { body: { email, password: PASSWORD } });
    expect(signIn.statusCode).toBe(403);

    expect((await t.http.inject({ method: 'GET', url: '/v1/me' })).statusCode).toBe(401);
    expect((await withKey('kt_not-a-real-key', '/v1/me')).statusCode).toBe(401);

    const owner = await signUpVerified(t, uniqueEmail('owner'), 'Owner');
    // Signed in but no organization yet.
    expect((await owner.request('GET', '/v1/me')).statusCode).toBe(403);
    await createOrg(owner, 'Validation Org');

    // The auth library's own API key routes are closed; keys go through /v1/api-keys.
    expect((await owner.request('POST', '/v1/auth/api-key/create', { body: { name: 'x' } })).statusCode).toBe(404);
    expect((await owner.request('POST', '/v1/api-keys', { body: {} })).statusCode).toBe(400);
    expect((await owner.request('POST', '/v1/api-keys', { body: { name: 'ok', admin: true } })).statusCode).toBe(400);
  });
});
