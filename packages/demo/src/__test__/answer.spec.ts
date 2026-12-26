import { describe, expect, it } from 'vitest';
import { VISIT_COOKIE } from '../constants/demo.ts';
import { newVisit } from '../helpers/visit.ts';
import { PLACES } from '../recording.ts';
import { buyer, eventNamed, organizer, STORE } from './visitor.ts';

describe('whoever comes in', () => {
  it('is who they chose to be, until they leave', async () => {
    const visitor = organizer();
    expect(await visitor.get('/v1/auth/get-session')).toMatchObject({
      user: { name: 'Meera Rao' },
    });
    await visitor.send('POST', '/v1/auth/sign-out');
    expect(await visitor.get('/v1/auth/get-session')).toBeNull();
    expect((await visitor.send('GET', '/v1/account')).status).toBe(401);
  });

  it('keeps what they wished for and how they like the page', async () => {
    const visitor = buyer();
    const { id } = await eventNamed(visitor, 'One Night, No Encore');
    await visitor.send('PUT', `/v1/account/saved/${id}`);
    await visitor.send('PUT', `/v1/account/saved/${id}`);
    expect(await visitor.get('/v1/account/wishes')).toEqual({ saved: [id], waits: [] });
    await visitor.send('DELETE', `/v1/account/saved/${id}`);
    expect(await visitor.get('/v1/account/wishes')).toEqual({ saved: [], waits: [] });

    const preferences = { theme: 'light', hourCycle: 'h23', timezone: 'Asia/Kolkata' };
    await visitor.send('PUT', '/v1/account/preferences', {
      ...preferences,
      more: 'x'.repeat(9_000),
    });
    expect(await visitor.get('/v1/account')).toMatchObject({ preferences });

    await visitor.send('PUT', '/v1/account/preferences', { theme: 'अ', timezone: 'Mars/Base' });
    expect(await visitor.get('/v1/account')).toMatchObject({
      preferences: { theme: 'dark', hourCycle: 'h12', timezone: null },
    });
  });

  it('gets a clean no for what is not there', async () => {
    for (const path of [
      '/v1/nothing',
      `${STORE}/events/x`,
      '/v1/store/nobody',
      '/v1/store/constructor',
      `${STORE}/series/constructor`,
      '/v1/orders/x',
    ]) {
      expect({ path, status: (await organizer().send('GET', path)).status }).toEqual({
        path,
        status: 404,
      });
    }
  });

  it('has an answer also for what no page of ours would ask', async () => {
    const orderFor = (change: object) => {
      const order = { n: 1, event: 0, seats: [], standing: [], heldAt: 1, paidAt: 1, ...change };
      const visit = { ...newVisit(PLACES.recordedAt), orders: [order], saved: [99_999] };
      return btoa(JSON.stringify(visit));
    };
    const forged = [
      orderFor({ event: 99_999 }),
      orderFor({ standing: [[40, 1]] }),
      orderFor({ standing: [[0, 100_000_000]] }),
      orderFor({ seats: [4_294_967_295] }),
      orderFor({ heldAt: 'yesterday' }),
    ];
    for (const cookie of forged) {
      const visitor = buyer();
      visitor.cookies.set(VISIT_COOKIE, cookie);
      for (const path of [
        '/v1/account/tickets',
        '/v1/account/wishes',
        '/v1/account/wishes/events',
      ]) {
        expect((await visitor.send('GET', path)).status).toBe(200);
      }
    }
    for (const path of [
      '/v1/discover?from=%2B275760-09-13T00:00:00.000Z&limit=-1&cursor=x&level=x',
      '/v1/audit-events?kind=x',
      '/v1/audit-events?kind=constructor',
      '/v1/reports/sales?from=x&to=y',
      '/v1/orders?cursor=x&limit=-5&status=x',
    ]) {
      expect({ path, status: (await organizer().send('GET', path)).status }).toEqual({
        path,
        status: 200,
      });
    }
    const { id } = await eventNamed(buyer(), 'Midnight Qawwali');
    for (const body of [{ generalAdmission: [null] }, { seatIds: [null] }, { seatIds: 4 }, 'x']) {
      const response = await buyer().send('POST', `${STORE}/events/${id}/holds`, body as object);
      expect(response.status).toBe(422);
    }
  });
});
