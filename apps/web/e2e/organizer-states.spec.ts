import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { API_URL } from '@e2e/addresses';
import { holdBack, lookAway, type Show, showOnSale, typeMailedCode } from '@e2e/support';

// What an organizer sees while the dashboard waits for an answer, when none comes, and when there is nothing yet

/** Signs in as the organizer of a show and opens one of the dashboard's pages. */
async function openDashboard(page: Page, { email }: Pick<Show, 'email'>, path = '') {
  await page.goto(`/login?next=/dashboard${path}`);
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, email);
  await page.waitForURL(`/dashboard${path}`);
}

/** Lets an answer through, changed. */
const rewrite = <Answer>(page: Page, url: string | RegExp, change: (answer: Answer) => unknown) =>
  page.route(url, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change((await response.json()) as Answer) });
  });

declare global {
  interface Window {
    /** How far things have moved since the page opened, as the browser scores it. */
    shifted: number;
  }
}

/** Of the event every test puts on sale. */
const PLACES = 120;
const UPCOMING = '**/v1/events?when=upcoming*';
interface UpcomingShows {
  shows: { capacity: number; available: number; sold: number; held: number; soldLastHour: number }[];
}
/** The one event is selling, and this much of it. */
const selling = (page: Page, sold: number) =>
  rewrite<UpcomingShows>(page, UPCOMING, ({ shows: [show], ...rest }) => ({ ...rest, shows: [{ ...show, sold, held: 0, available: show!.capacity - sold, soldLastHour: 3 }] }));

const bar = (page: Page) => page.getByRole('navigation', { name: 'Dashboard' });
const alerts = (page: Page) => page.getByRole('main').getByRole('alert');

test('without a connection the dashboard keeps its bar and the name of the page, and can try again', async ({ page }) => {
  await openDashboard(page, await showOnSale(), '/orders');
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  const top = async () => Math.round((await page.getByRole('heading', { level: 1, name: 'Orders' }).boundingBox())!.y);
  const before = await top();

  await page.route(`${API_URL}/**`, (route) => route.abort());
  await page.reload();
  await expect(alerts(page)).toContainText('Your dashboard did not load');
  await expect(page.getByRole('banner')).toBeVisible();
  expect(await top()).toBe(before);
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  await page.unroute(`${API_URL}/**`);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  await expect(bar(page)).toBeVisible();
});

test('an address that leads nowhere, and a page that breaks, keep the bar', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/nowhere/at-all');
  await expect(page.getByRole('heading', { level: 1, name: 'We could not find this page' })).toBeVisible();
  await expect(bar(page)).toBeVisible();
  await page.getByRole('link', { name: 'Back to today' }).click();
  await expect(page).toHaveURL('/dashboard');

  await page.goto(`/dashboard/shows/${randomUUID()}`);
  await expect(page.getByRole('heading', { level: 1, name: 'We could not find this event' })).toBeVisible();

  // An answer this page cannot draw
  await rewrite<object>(page, '**/v1/money', (money) => ({ ...money, totals: null }));
  await page.goto('/dashboard/money');
  await expect(page.getByRole('heading', { level: 1, name: 'This page did not load' })).toBeVisible();
  await expect(bar(page)).toBeVisible();
});

test.describe('Today', () => {
  test('says once that there is no connection, and names a part that failed alone', async ({ page }) => {
    const show = await showOnSale();
    await openDashboard(page, show);
    const event = page.getByRole('link', { name: new RegExp(show.name) }).first();
    await expect(event).toBeVisible();

    const others = /\/v1\/(?!account$)/;
    await page.route(others, (route) => route.abort());
    await page.reload();
    await expect(alerts(page)).toHaveCount(1);
    await expect(alerts(page)).toContainText(/^Your next events, .+ and .+ did not load\. We could not reach Kataar/);
    await page.unroute(others);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(event).toBeVisible();
    await expect(alerts(page)).toHaveCount(0);

    await page.route('**/v1/money', (route) => route.abort());
    await page.reload();
    await expect(alerts(page)).toContainText('Your money did not load');
    await expect(event).toBeVisible();
    await expect(page.getByText('No orders yet')).toBeVisible();
  });

  for (const sold of [0, 12]) {
    test(`stands still when the answers arrive, with ${sold} sold in the last hour`, async ({ page }) => {
      const show = await showOnSale();
      if (sold > 0) await selling(page, sold);
      await openDashboard(page, show);
      const open = page.getByRole('link', { name: new RegExp(show.name) }).first();
      await expect(open).toBeVisible();

      const release = await holdBack(page, /\/v1\/(events|orders|money|team)/);
      await page.addInitScript(() => {
        window.shifted = 0;
        new PerformanceObserver((list) => {
          for (const shift of list.getEntries()) window.shifted += (shift as PerformanceEntry & { value: number }).value;
        }).observe({ type: 'layout-shift', buffered: true });
      });
      await page.reload();
      // The loader, where who they are was not known at once, and the bars where it was
      await expect(page.getByText(/^(Loading|Getting) your next events/)).toBeAttached();
      await expect(page.locator('main').locator('.strokes, .loader').first()).toBeVisible();
      release();
      await expect(open).toBeVisible();
      await expect(page.getByText('No orders yet')).toBeVisible();
      await expect(page.getByText(/^Loading /)).toHaveCount(0);
      expect(await page.evaluate(() => window.shifted)).toBeLessThan(0.05);
    });
  }

  test('does not say that a sold-out event is selling', async ({ page }) => {
    const show = await showOnSale();
    await selling(page, PLACES);
    await openDashboard(page, show);
    const lead = page.getByRole('link', { name: new RegExp(show.name) }).first();
    await expect(lead).toContainText('Sold out');
    await expect(page.getByText('Selling now')).toHaveCount(0);
  });
});

test('an event has its poster before anything is known about it, and a way out when it does not load', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  const poster = page.locator('.poster svg').filter({ visible: true }).first();

  const release = await holdBack(page, '**/v1/events/*/sales');
  await page.reload();
  await expect(page.getByText(/^(Loading|Getting) this event/)).toBeAttached();
  await expect(poster).toBeVisible();
  release();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();

  await page.unrouteAll();
  await page.route('**/v1/events/*/sales', (route) => route.abort());
  await page.reload();
  await expect(alerts(page)).toContainText('This event did not load');
  await expect(poster).toBeVisible();
  await page.getByRole('link', { name: 'All events' }).click();
  await expect(page).toHaveURL('/dashboard/shows');
});

interface OneEvent {
  now: string;
  show: { capacity: number; held: number; sold: number; available: number };
}
const SALES = '**/v1/events/*/sales';

test('an event stands still while people start and stop paying', async ({ page }) => {
  const show = await showOnSale();
  let held = 0;
  await rewrite<OneEvent>(page, SALES, (sales) => ({ ...sales, show: { ...sales.show, held, available: sales.show.capacity - held } }));
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const below = page.getByRole('heading', { name: 'By section' });
  const paying = page.getByText('2 being paid for', { exact: true });
  await expect(below).toBeVisible();
  const before = (await below.boundingBox())!.y;
  held = 2;
  await lookAway(page, false);
  await expect(paying).toBeVisible();
  expect((await below.boundingBox())!.y).toBe(before);
  held = 0;
  await lookAway(page, false);
  await expect(paying).toHaveCount(0);
  await expect(page.getByText('0 being paid for', { exact: true })).toBeHidden();
  expect((await below.boundingBox())!.y).toBe(before);
});

test('a full house and an event that is over say what that means', async ({ page }) => {
  const show = await showOnSale();
  await rewrite<OneEvent>(page, SALES, (sales) => ({ ...sales, show: { ...sales.show, sold: PLACES, held: 0, available: 0 } }));
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(page.getByText(`All ${PLACES} places have an owner.`)).toBeVisible();

  // The page asks every few seconds, and an answer may be on its way right now
  await page.unrouteAll({ behavior: 'wait' });
  const money = { currency: 'INR', salesMinor: 250_000, refundedMinor: 0, feeMinor: 5_000, gstMinor: 900, yoursMinor: 244_100 };
  await rewrite<OneEvent>(page, SALES, (sales) => ({ ...sales, now: '2030-01-16T14:30:00.000Z', money }));
  await page.reload();
  // It started on the 15th, and money leaves two days after that
  await expect(page.getByText('The money can leave from Thu, 17 Jan.')).toBeVisible();
});

test('settings say which part did not load, and let it be tried again', async ({ page }) => {
  await openDashboard(page, await showOnSale(), '/settings/security');
  await expect(page.getByText('This device')).toBeVisible();
  await page.route('**/v1/auth/list-sessions*', (route) => route.abort());
  await page.reload();
  await expect(alerts(page)).toContainText('Your devices did not load');
  await expect(page.getByText('No passkeys yet')).toBeVisible();
  await page.unroute('**/v1/auth/list-sessions*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('This device')).toBeVisible();
});
