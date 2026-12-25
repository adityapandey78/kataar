import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import type { Json, OrderList } from '@kataar/shared';
import { lookAway, openDashboard, popupOpened, showOnSale } from '@e2e/support';

// A list that goes on: twice by itself, and then for whoever asks

const PAGE = 50;
type Orders = Json<OrderList>;

const order = (nth: number): Orders['orders'][number] => ({
  id: randomUUID(),
  reference: String(nth).padStart(8, '0'),
  status: 'sold',
  refundRefused: false,
  createdAt: '2027-01-10T04:00:00.000Z',
  event: {
    id: randomUUID(),
    name: 'Monsoon Sessions',
    startsAt: '2030-01-15T14:30:00.000Z',
    timezone: 'Asia/Kolkata',
    cancelled: false,
  },
  buyer: { name: `Buyer ${nth}`, email: `buyer-${nth}@example.test` },
  tickets: 1,
  boxOffice: null,
  totalMinor: 0,
  bookingFeeMinor: 0,
  currency: 'INR',
  provider: null,
});

/** An organizer with five pages of orders, and the pages after the first that were asked for. */
const openOrders = async (
  page: Page,
): Promise<{ pages: Orders['orders'][]; asked: number[]; failing: Set<number> }> => {
  const pages = Array.from({ length: 5 }, (_, nth) =>
    Array.from({ length: PAGE }, (_, row) => order(nth * PAGE + row + 1)),
  );
  const asked: number[] = [];
  const failing = new Set<number>();
  await page.route(/\/v1\/orders\?/, async (route) => {
    const nth = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    if (nth > 0) {
      asked.push(nth);
    }
    if (failing.has(nth)) {
      return route.abort();
    }
    const answer: Orders = {
      orders: pages[nth]!,
      nextCursor: nth < pages.length - 1 ? String(nth + 1) : null,
    };
    await route.fulfill({
      json: answer,
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
    });
  });
  await openDashboard(page, await showOnSale(), '/orders');
  await expect(rows(page)).toHaveCount(PAGE);
  return { pages, asked, failing };
};

const rows = (page: Page) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: 'Monsoon Sessions' });
const more = (page: Page) => page.getByRole('button', { name: 'Show more' });
const said = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words });

test('the next page comes by itself twice, and then there is a button that leads the keyboard on', async ({
  page,
}) => {
  const { asked } = await openOrders(page);
  // Not before somebody gets near its end
  expect(asked).toEqual([]);
  await more(page).scrollIntoViewIfNeeded();
  await expect(rows(page)).toHaveCount(2 * PAGE);
  await expect(said(page, '100 orders shown')).toHaveCount(1);
  // Whoever reads is not moved. Only whoever stands on the button is led on
  await expect(page.locator('body')).toBeFocused();
  await more(page).focus();
  await expect(rows(page)).toHaveCount(3 * PAGE);
  await expect(rows(page).nth(2 * PAGE)).toBeFocused();

  await more(page).scrollIntoViewIfNeeded();
  await expect(more(page)).toBeInViewport();
  await more(page).focus();
  expect(asked).toEqual([1, 2]);
  await page.keyboard.press('Enter');
  await expect(rows(page)).toHaveCount(4 * PAGE);
  await expect(rows(page).nth(3 * PAGE)).toBeFocused();
  await expect(said(page, '200 orders shown')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(
    rows(page)
      .nth(3 * PAGE)
      .getByRole('link'),
  ).toBeFocused();

  await more(page).click();
  await expect(rows(page)).toHaveCount(5 * PAGE);
  await expect(more(page)).toHaveCount(0);
  // Each page was asked for once, and coming back to the tab asks for none of them again
  await lookAway(page, true);
  const newest = page.waitForResponse((answer) => /\/v1\/orders\?/.test(answer.url()));
  await lookAway(page, false);
  await newest;
  expect(asked).toEqual([1, 2, 3, 4]);
});

test('whoever reads further down is told of new orders, and the rows wait until they want them', async ({
  page,
}) => {
  const { pages } = await openOrders(page);
  await more(page).scrollIntoViewIfNeeded();
  await expect(rows(page)).toHaveCount(2 * PAGE);
  pages[0]!.unshift({ ...order(0), buyer: { name: 'The Newest', email: 'newest@example.test' } });
  await lookAway(page, true);
  await lookAway(page, false);
  const tell = page.getByRole('button', { name: '1 new order' });
  await expect(tell).toBeVisible();
  await expect(rows(page)).toHaveCount(2 * PAGE);
  await expect(rows(page).first()).not.toContainText('The Newest');
  await tell.click();
  await expect(rows(page).first()).toContainText('The Newest');
  await expect(tell).toHaveCount(0);
});

test('scrolling back to the top shows new orders without a press', async ({ page }) => {
  const { pages } = await openOrders(page);
  // It asks for the newest once it has noticed that somebody reads further down
  const noticed = page.waitForRequest(/\/v1\/orders\?/);
  await page.evaluate(() => window.scrollTo(0, 400));
  await noticed;
  pages[0]!.unshift({ ...order(0), buyer: { name: 'The Newest', email: 'newest@example.test' } });
  await page.evaluate(() => window.scrollTo(0, 0));
  // Sooner than the rhythm of the list, which is 15 seconds
  await expect(rows(page).first()).toContainText('The Newest');
});

test('a page that did not come is not asked for again by itself', async ({ page }) => {
  await page.clock.install();
  const { asked, failing } = await openOrders(page);
  failing.add(1);
  await more(page).scrollIntoViewIfNeeded();
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await page.clock.runFor(60_000);
  expect(asked).toEqual([1]);
  await expect(rows(page)).toHaveCount(PAGE);

  failing.clear();
  await more(page).click();
  await expect(rows(page).nth(PAGE)).toBeFocused();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('orders and the activity can be asked for by day, and the address keeps the days', async ({
  page,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/orders');
  await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  const chooseDays = async () => {
    await page.getByRole('button', { name: /^Dates/ }).click();
    const calendar = await popupOpened(page);
    await calendar.getByRole('button', { name: 'Previous month' }).click();
    await calendar.getByRole('gridcell', { name: /\b20\b/ }).click();
    await calendar.getByRole('gridcell', { name: /\b10\b/ }).click();
    await calendar.getByRole('button', { name: 'Done' }).click();
  };

  const asked = page.waitForRequest((request) => /\/v1\/orders\?.*from=/.test(request.url()));
  await chooseDays();
  await expect(page).toHaveURL(/orders\?from=\d{4}-\d\d-10&to=\d{4}-\d\d-20$/);
  // Whole days where this person is: the last one ends when the next begins
  const { searchParams } = new URL((await asked).url());
  const there = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Los_Angeles',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const dayAndTime = (name: string) =>
    there
      .formatToParts(new Date(searchParams.get(name)!))
      .flatMap(({ type, value }) => (type === 'literal' ? [] : [value]));
  expect(dayAndTime('from')).toEqual(['10', '00', '00']);
  expect(dayAndTime('to')).toEqual(['21', '00', '00']);
  await expect(page.getByRole('heading', { name: 'No orders like that' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Dates 10 .* to 20 / })).toBeVisible();
  await page.getByRole('button', { name: 'Show all orders' }).click();
  await expect(page).toHaveURL('/dashboard/orders');

  // The last day counts to its end. Yesterday too, in case midnight passes while the store is opened
  const day = (ago: number) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(
      Date.now() - ago * 86_400_000,
    );
  await page.goto(`/dashboard/settings/activity?from=${day(1)}&to=${day(0)}`);
  await expect(page.getByText('opened the store')).toBeVisible();
  await chooseDays();
  await expect(page).toHaveURL(/activity\?from=\d{4}-\d\d-10&to=\d{4}-\d\d-20$/);
  await expect(page.getByRole('heading', { name: 'Nothing like that so far' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('opened the store')).toBeVisible();
});
