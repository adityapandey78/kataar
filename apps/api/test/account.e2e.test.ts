import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AccountView, Json } from '@kataar/shared';
import {
  Client,
  createOrganizer,
  createTestApp,
  inviteMember,
  PASSWORD,
  setPassword,
  signInWithCode,
  signUp,
  type TestApp,
  uniqueEmail,
  WEB_ORIGIN,
} from '@test/support.js';

const NEW_PASSWORD = 'another-long-password-42';

const account = async (client: Client) =>
  (await client.request('GET', '/v1/account')).json<Json<AccountView>>();
const createOrg = (client: Client, slug: string, name = 'Rang Concerts', extra: object = {}) =>
  client.request('POST', '/v1/auth/organization/create', { body: { name, slug, ...extra } });
const slugFor = (label: string) => `${label}-${uniqueEmail('x').slice(2, 10)}`;
const savePreferences = (client: Client, body: object) =>
  client.request('PUT', '/v1/account/preferences', { body });
const tokenIn = (link: URL) => new URLSearchParams(link.hash.slice(1)).get('token') ?? '';

describe('accounts (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.app.close());

  const signIn = async (email: string, password: string) => {
    const client = new Client(t.http);
    const { statusCode } = await client.request('POST', '/v1/auth/sign-in/email', {
      body: { email, password },
    });
    return { client, statusCode };
  };

  const requestReset = (email: string) =>
    new Client(t.http).request('POST', '/v1/auth/request-password-reset', { body: { email } });
  const reset = (token: string) =>
    new Client(t.http).request('POST', '/v1/auth/reset-password', {
      body: { token, newPassword: NEW_PASSWORD },
    });

  describe('who am I', () => {
    it('answers before there is an organization, and after', async () => {
      const email = uniqueEmail('new');
      const client = await signUp(t, email, 'Asha Rao');
      expect(await account(client)).toMatchObject({
        user: { name: 'Asha Rao', email },
        hasPassword: false,
        preferences: { theme: 'dark', hourCycle: 'h12', timezone: null },
        organizations: [],
        active: null,
      });

      const slug = slugFor('rang');
      await createOrg(client, slug);
      const { organizations, active } = await account(client);
      expect(organizations).toMatchObject([{ name: 'Rang Concerts', slug, role: 'owner' }]);
      expect(active).toMatchObject({ slug, role: 'owner' });
      expect(active?.permissions).toContain('team.manage');
    });

    it('starts a new session in the organization the person joined first', async () => {
      const email = uniqueEmail('returning');
      const before = await signUp(t, email, 'Returning');
      const slug = slugFor('first');
      await createOrg(before, slug);
      await createOrg(before, slugFor('second'));
      expect((await account(await signInWithCode(t, email))).active).toMatchObject({ slug });
    });

    it('switches between organizations, each with its own role', async () => {
      const organizer = await createOrganizer(t);
      const member = await inviteMember(t, organizer, 'support');
      await createOrg(member, slugFor('own'));
      expect((await account(member)).active).toMatchObject({ role: 'owner' });
      await member.request('POST', '/v1/auth/organization/set-active', {
        body: { organizationId: organizer.orgId },
      });
      const { organizations, active } = await account(member);
      expect(organizations).toHaveLength(2);
      expect(active).toMatchObject({ id: organizer.orgId, role: 'support' });
    });

    it('shows no organization once the active one has removed them', async () => {
      const organizer = await createOrganizer(t);
      const email = uniqueEmail('gone');
      const member = await inviteMember(t, organizer, 'support', email);
      await organizer.owner.request('POST', '/v1/auth/organization/remove-member', {
        body: { memberIdOrEmail: email },
      });
      expect(await account(member)).toMatchObject({ organizations: [], active: null });
    });
  });

  describe('preferences', () => {
    // Browsers ask before sending these from the web app's address. Without a yes, the request never leaves.
    it.each(['GET', 'POST', 'PUT', 'DELETE'])('lets the web app send %s', async (method) => {
      const answer = await t.http.inject({
        method: 'OPTIONS',
        url: '/v1/account/preferences',
        headers: {
          origin: WEB_ORIGIN,
          'access-control-request-method': method,
          'access-control-request-headers': 'content-type',
        },
      });
      expect(answer.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
      expect(String(answer.headers['access-control-allow-methods']).split(/,\s*/)).toContain(
        method,
      );
    });

    it('keeps them for one person and nobody else, saved once or twice', async () => {
      const mine = await signUp(t, uniqueEmail('mine'), 'Mine');
      const other = await signUp(t, uniqueEmail('other'), 'Other');
      const preferences = { theme: 'dark', hourCycle: 'h23', timezone: 'Asia/Kolkata' };
      expect((await savePreferences(mine, { ...preferences, theme: 'system' })).statusCode).toBe(
        200,
      );
      expect((await savePreferences(mine, preferences)).json()).toEqual(preferences);
      expect((await account(mine)).preferences).toEqual(preferences);
      expect((await account(other)).preferences.theme).toBe('dark');
    });

    it.each([
      { theme: 'pink', hourCycle: 'h12', timezone: null },
      { theme: 'dark', hourCycle: 'h24', timezone: null },
      { theme: 'dark', hourCycle: 'h12', timezone: 'Mars/Olympus' },
      { theme: 'dark', hourCycle: 'h12' },
      { theme: 'dark', hourCycle: 'h12', timezone: null, userId: 'someone-else' },
    ])('refuses %j', async (body) => {
      const client = await signUp(t, uniqueEmail('bad'), 'Bad');
      expect((await savePreferences(client, body)).statusCode).toBe(400);
    });
  });

  describe('organizations', () => {
    it('refuses store addresses that would not work or belong to Kataar', async () => {
      const client = await signUp(t, uniqueEmail('slug'), 'Slug');
      for (const slug of ['dashboard', 'Rang', 'rang/bhavan', 'a']) {
        expect((await createOrg(client, slug)).statusCode).toBe(400);
      }
    });

    it('refuses blank and oversized names, and fields nothing uses', async () => {
      const client = await signUp(t, uniqueEmail('name'), 'Name');
      expect((await createOrg(client, slugFor('blank'), '   ')).statusCode).toBe(400);
      expect((await createOrg(client, slugFor('long'), 'x'.repeat(61))).statusCode).toBe(400);
      expect(
        (await createOrg(client, slugFor('logo'), 'Fine', { logo: 'https://example.test/x.png' }))
          .statusCode,
      ).toBe(400);
    });

    it('can be renamed, but keeps the address buyers already have', async () => {
      const { owner, slug } = await createOrganizer(t);
      const update = (data: object) =>
        owner.request('POST', '/v1/auth/organization/update', { body: { data } });
      expect((await update({ name: 'New Name' })).statusCode).toBe(200);
      expect((await update({ slug: slugFor('moved') })).statusCode).toBe(400);
      expect((await account(owner)).active).toMatchObject({ name: 'New Name', slug });
    });

    it('leaves closed every route of the auth library the app does not use', async () => {
      const { owner, orgId } = await createOrganizer(t);
      for (const [method, path] of [
        ['POST', 'organization/delete'],
        ['GET', 'organization/list-members'],
        ['GET', 'organization/get-full-organization'],
        ['POST', 'organization/create-role'],
        ['POST', 'delete-user'],
        ['POST', 'change-email'],
        ['GET', 'list-accounts'],
      ] as const) {
        const { statusCode } = await owner.request(
          method,
          `/v1/auth/${path}`,
          method === 'POST' ? { body: { organizationId: orgId } } : {},
        );
        expect({ path, statusCode }).toEqual({ path, statusCode: 404 });
      }
    });
  });

  describe('passwords', () => {
    it('replaces a forgotten password once, and ends every session', async () => {
      const email = uniqueEmail('forgot');
      await signUp(t, email, 'Forgetful');
      await setPassword(t, email);
      const { client: before } = await signIn(email, PASSWORD);
      expect((await requestReset(email)).statusCode).toBe(200);
      const token = tokenIn(t.mail.linkSentTo(email));

      expect((await reset(token)).statusCode).toBe(200);
      expect((await before.request('GET', '/v1/account')).statusCode).toBe(401);
      expect((await signIn(email, PASSWORD)).statusCode).toBe(401);
      expect((await signIn(email, NEW_PASSWORD)).statusCode).toBe(200);
      expect((await reset(token)).statusCode).toBe(400);
      expect(t.mail.sent.findLast((mail) => mail.to === email)?.subject).toBe(
        'Your Kataar password was changed',
      );
    });

    it('answers the same for an address nobody uses, and sends nothing', async () => {
      const email = uniqueEmail('nobody');
      const known = uniqueEmail('somebody');
      await signUp(t, known, 'Somebody');
      expect((await requestReset(email)).json()).toEqual((await requestReset(known)).json());
      expect(t.mail.sent.some((mail) => mail.to === email)).toBe(false);
    });

    it('takes as long for an address nobody uses as for one with an account', async () => {
      const known = uniqueEmail('timed');
      await signUp(t, known, 'Timed');
      const { send } = t.mail;
      t.mail.send = () => new Promise(() => undefined); // a mail server that never answers
      try {
        expect((await requestReset(known)).statusCode).toBe(200);
      } finally {
        t.mail.send = send;
      }
    });

    it('limits each kind of mail to an address, without one using up another', async () => {
      const email = uniqueEmail('flooded');
      const { owner } = await createOrganizer(t, 'flooder');
      const kinds = {
        reset: () => requestReset(email),
        invitation: () =>
          owner.request('POST', '/v1/auth/organization/invite-member', {
            body: { email, role: 'support', resend: true },
          }),
        code: () =>
          owner.request('POST', '/v1/auth/email-otp/send-verification-otp', {
            body: { email, type: 'sign-in' },
          }),
      };
      for (const [kind, ask] of Object.entries(kinds)) {
        const statuses: number[] = [];
        for (let i = 0; i < 6; i++) {
          statuses.push((await ask()).statusCode);
        }
        expect({ kind, statuses }).toEqual({ kind, statuses: [200, 200, 200, 200, 200, 429] });
      }
    });

    it('refuses a password shorter than 12 characters', async () => {
      const email = uniqueEmail('short');
      await signUp(t, email, 'Short');
      await expect(setPassword(t, email, 'elevenchars')).rejects.toThrow('400');
    });

    it('lets someone who signs in with codes add a password', async () => {
      const email = uniqueEmail('codes');
      const buyer = await signInWithCode(t, email);
      expect((await account(buyer)).hasPassword).toBe(false);
      await requestReset(email);
      await reset(tokenIn(t.mail.linkSentTo(email)));
      const { client } = await signIn(email, NEW_PASSWORD);
      expect((await account(client)).hasPassword).toBe(true);
    });

    it('changes a known password, signs out other devices and says so by mail', async () => {
      const email = uniqueEmail('change');
      await signUp(t, email, 'Changer');
      await setPassword(t, email);
      const { client: here } = await signIn(email, PASSWORD);
      const { client: elsewhere } = await signIn(email, PASSWORD);
      const change = (currentPassword: string) =>
        here.request('POST', '/v1/auth/change-password', {
          body: { currentPassword, newPassword: NEW_PASSWORD, revokeOtherSessions: true },
        });

      expect((await change('not-the-password-1')).statusCode).toBe(400);
      expect(
        t.mail.sent.filter((mail) => mail.to === email && mail.subject.includes('changed')),
      ).toHaveLength(1); // from setting it
      expect((await change(PASSWORD)).statusCode).toBe(200);
      expect(
        t.mail.sent.filter((mail) => mail.to === email && mail.subject.includes('changed')),
      ).toHaveLength(2);
      expect((await elsewhere.request('GET', '/v1/account')).statusCode).toBe(401);
      expect((await here.request('GET', '/v1/account')).statusCode).toBe(200);
    });
  });

  // Whoever signs up with someone else's address and a password would keep that password once the owner confirms it.
  it('has no way to sign up without proving the address first', async () => {
    const email = uniqueEmail('squatted');
    const squatter = new Client(t.http);
    const attempt = await squatter.request('POST', '/v1/auth/sign-up/email', {
      body: { email, password: PASSWORD, name: 'Squatter' },
    });
    expect(attempt.statusCode).toBe(404);
    expect(
      (await squatter.request('POST', '/v1/auth/send-verification-email', { body: { email } }))
        .statusCode,
    ).toBe(404);
    await signUp(t, email, 'Rightful');
    expect((await signIn(email, PASSWORD)).statusCode).toBe(401);
  });

  it('changes a name within limits', async () => {
    const client = await signUp(t, uniqueEmail('rename'), 'Before');
    const rename = (name: string) =>
      client.request('POST', '/v1/auth/update-user', { body: { name } });
    expect((await rename('After')).statusCode).toBe(200);
    expect((await rename('x'.repeat(81))).statusCode).toBe(400);
    expect((await account(client)).user.name).toBe('After');
  });
});
