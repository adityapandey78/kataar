import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import type { EventSetup, Json } from '@kataar/shared';
import { API_URL } from '@e2e/addresses';
import { holdBack, holdSeat, lookAway, openDashboard, openEventSignedIn, type Show, showOnSale, signInWithCode } from '@e2e/support';

// How often the pages ask, and what they say when they show what they remember

/** The questions to the API from here on. */
function questions(page: Page): string[] {
  const asked: string[] = [];
  page.on('request', (request) => request.method() === 'GET' && request.url().startsWith(`${API_URL}/v1/`) && asked.push(new URL(request.url()).pathname));
  return asked;
}

const bar = (page: Page) => page.getByRole('navigation', { name: 'Dashboard' });
/** The row of an event that leads to its page. */
const row = (page: Page, name: string) => page.getByRole('main').getByRole('link', { name: new RegExp(`^${name}`) });

async function getFreeTicket(page: Page, show: Show): Promise<void> {
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
}

test('Today asks at most ten times a minute', async ({ page }) => {
  await openDashboard(page, await showOnSale(), '/orders');
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await page.clock.install();
  const asked = questions(page);
  const opened = await page.evaluate(() => Date.now());
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your store' })).toBeVisible();
  // From here on only this test moves the time, second by second, or everything that is due in between would be asked at once
  const paused = (await page.evaluate(() => Date.now())) + 2_000;
  await page.clock.pauseAt(paused);
  for (let time = paused; time < opened + 58_000; time += 1_000) await page.clock.runFor(1_000);
  expect(asked.length).toBeLessThanOrEqual(10);
  // And yet what is being sold is looked at again
  expect(asked.filter((path) => path === '/v1/orders').length).toBeGreaterThan(2);
});

test('who somebody is, is asked once from Explore to an event, back, and to their tickets', async ({ page }) => {
  const name = `Walk ${randomUUID().slice(0, 8)}`;
  await openEventSignedIn(page, await showOnSale({ name }));
  const asked = questions(page);
  await page.goto(`/explore?${new URLSearchParams({ q: name })}`);
  const event = page.locator('.explore-results').getByRole('link', { name: new RegExp(name) }).first();
  await event.click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.goBack();
  await expect(event).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /tickets/i }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  expect(asked.filter((path) => path === '/v1/account')).toHaveLength(1);
});

test('without a connection a page shows what it remembers and says so, and asks again', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows');
  const event = row(page, show.name);
  await expect(event).toBeVisible();
  await bar(page).getByRole('link', { name: 'Team' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team' })).toBeVisible();

  await page.route(`${API_URL}/**`, (route) => route.abort());
  await bar(page).getByRole('link', { name: 'Events' }).click();
  await expect(event).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Your events did not load');
  await page.unroute(`${API_URL}/**`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await expect(event).toBeVisible();
});

test('without a connection a buyer still sees the tickets they looked at before, and that they may be old', async ({ page }) => {
  const show = await showOnSale({ free: true });
  await getFreeTicket(page, show);
  const places = page.getByRole('navigation', { name: 'Main' });
  await places.getByRole('link', { name: /tickets/i }).click();
  const theirs = page.getByRole('region', { name: 'Next up' });
  await expect(theirs).toContainText(show.name);
  await places.getByRole('link', { name: 'Explore' }).click();
  await page.waitForURL('/explore');
  await expect(theirs).toHaveCount(0);

  await page.route(`${API_URL}/v1/account/tickets`, (route) => route.abort());
  await places.getByRole('link', { name: /tickets/i }).click();
  await expect(theirs).toContainText(show.name);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('We could not reach Kataar.');
});

test('after a change no page opens with what was true before it', async ({ page }) => {
  const { organizer, email, eventId } = await showOnSale();
  const first = (await (await organizer.get(`/v1/events/${eventId}`)).json()) as Json<EventSetup>;
  const draft = { venueId: first.venueId, name: 'A First Try', type: 'stand-up', startsAt: first.startsAt, ticketTypes: first.ticketTypes.map(({ id: _id, ...type }) => type) };
  expect((await organizer.post('/v1/events', { data: draft })).ok()).toBe(true);
  await openDashboard(page, { email }, '/shows?when=draft');
  await row(page, 'A First Try').click();
  await page.getByRole('link', { name: 'Change A First Try' }).click();
  await page.getByRole('textbox', { name: 'Event name' }).fill('Second Try');
  for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Continue' }).click();

  // Kept back, so that whatever is seen first would be from memory
  const goOn = await holdBack(page, '**/v1/events?*');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Second Try' })).toBeVisible();
  await bar(page).getByRole('link', { name: 'Events' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Drafts' }).click();
  await expect(page).toHaveURL(/when=draft/);
  await expect(row(page, 'A First Try')).toHaveCount(0);
  goOn();
  await expect(row(page, 'Second Try')).toBeVisible();
  await expect(row(page, 'A First Try')).toHaveCount(0);
});

test('the counter of the box office never opens with a sale that a colleague has closed', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  const counter = page.getByRole('heading', { name: 'Who is next?' });
  await expect(counter).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Box office' }).click();
  const sell = page.getByRole('link', { name: `Sell tickets for ${show.name}` });
  await expect(sell).toBeVisible();
  expect((await show.organizer.post(`/v1/events/${show.eventId}/close`)).ok()).toBe(true);

  const goOn = await holdBack(page, `**/v1/events/${show.eventId}/sales`);
  await sell.click();
  await page.waitForURL(`**/shows/${show.eventId}/box-office`);
  await expect(page.getByRole('main').locator('[aria-busy]').first()).toBeAttached();
  await expect(counter).toHaveCount(0);
  goOn();
  await expect(page.getByText('Nothing can be sold now')).toBeVisible();
  await expect(counter).toHaveCount(0);
});

test('tickets go with their owner who signs out in another tab, and the next person never sees them', async ({ page, context }) => {
  const show = await showOnSale({ free: true });
  await getFreeTicket(page, show);
  await page.goto('/tickets');
  const theirs = page.getByRole('region', { name: 'Next up' });
  await expect(theirs).toContainText(show.name);

  const other = await context.newPage();
  await other.goto('/tickets');
  await other.getByRole('button', { name: 'Account' }).click();
  await other.getByRole('button', { name: 'Sign out' }).click();
  await other.waitForURL('/');
  await page.waitForURL(/\/sign-in/);
  await expect(theirs).toHaveCount(0);

  // Kept back, so that whatever is seen first would be from memory
  const goOn = await holdBack(page, '**/v1/account/tickets');
  await signInWithCode(page);
  await page.waitForURL('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'My tickets' })).toBeAttached();
  await expect(theirs).toHaveCount(0);
  goOn();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
});

test('when somebody else signs in in another tab, the dashboard shows nothing of the one before', async ({ page, context }) => {
  const [first, second] = [await showOnSale({ name: 'First Night' }), await showOnSale({ name: 'Other Night' })];
  await openDashboard(page, first, '/shows');
  await expect(row(page, first.name)).toBeVisible();
  await context.clearCookies();
  await openDashboard(await context.newPage(), second);

  // Kept back, so that the rows of the one before would stay until then
  const goOn = await holdBack(page, '**/v1/events?*');
  await lookAway(page, true);
  await lookAway(page, false);
  await expect(row(page, first.name)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
  goOn();
  await expect(row(page, second.name)).toBeVisible();
  await expect(row(page, first.name)).toHaveCount(0);
});

test('once the session is over, the dashboard leads to signing in instead of to what it remembers', async ({ page, context }) => {
  await openDashboard(page, await showOnSale(), '/orders');
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await bar(page).getByRole('link', { name: 'Team' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team' })).toBeVisible();
  await context.clearCookies();
  await bar(page).getByRole('link', { name: 'Orders' }).click();
  await page.waitForURL(/\/login\?/);
});

test('a form never starts with what is remembered, or saving it would undo what a colleague changed', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/settings/organization');
  const seller = page.getByRole('textbox', { name: 'Legal name' });
  await expect(seller).toHaveValue('');
  await bar(page).getByRole('link', { name: 'Team' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team' })).toBeVisible();
  const profile = { legalName: 'Indie Nights LLP', address: '12 Church Street, Bengaluru 560001', email: 'hello@indie-nights.test', phone: null, gstin: null };
  expect((await show.organizer.put('/v1/organizer-profile', { data: profile })).ok()).toBe(true);

  const goOn = await holdBack(page, '**/v1/organizer-profile');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Who sells' })).toBeVisible();
  await expect(seller).toHaveCount(0);
  goOn();
  await expect(seller).toHaveValue('Indie Nights LLP');
});
