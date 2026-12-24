import { randomUUID } from 'node:crypto';
import { expect, type Locator, test } from '@playwright/test';
import { choose, holdSeat, keptKeys, listNamed, openEventSignedIn, popupOpened, showOnSale } from '@e2e/support';

test('anyone finds an event by place, kind, price and name, and comes back to the same list', async ({ page }) => {
  // Every other test puts events on sale too, so these two have a city of their own
  const city = `Town ${randomUUID().slice(0, 8)}`;
  const [song, play] = [await showOnSale({ name: 'Raga at Dawn', type: 'music-festivals', city }), await showOnSale({ name: 'Paper Crown', category: 'theatre', city, free: true })];
  const events = page.getByRole('main').getByRole('listitem').getByRole('link', { name: /Raga at Dawn|Paper Crown/ });
  const count = (words: string) => expect(page.getByText(words, { exact: true })).toBeVisible();

  await page.goto('/explore');
  // The list has a search box of its own once there are more than ten cities
  await listNamed(page, 'City').click();
  await popupOpened(page);
  const search = page.getByRole('searchbox', { name: 'Search: City' });
  if (await search.isVisible()) await search.fill(city);
  await page.getByRole('option', { name: city }).click();
  await expect(page.getByRole('heading', { level: 1, name: `What's on in ${city}` })).toBeVisible();
  await count('2 events');
  await expect(events).toHaveCount(2);

  const categories = page.getByRole('navigation', { name: 'Categories' });
  await expect(categories.getByRole('link')).toHaveCount(13);
  await expect(categories.getByRole('link', { name: 'Other events' })).toHaveCount(0);
  await categories.getByRole('link', { name: 'Music' }).click();
  // It stands under Festivals, and is found here too
  await count('1 event');
  await expect(events).toHaveText(/Raga at Dawn/);
  await expect(events).toHaveText(/Music festival/);

  await choose(page, 'Price', 'Free');
  await expect(page.getByRole('heading', { name: 'Nothing matches that' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Music' }).click();
  await count('1 event');
  await expect(events).toHaveText(/Paper Crown/);

  // The address says it all: a reload or a friend sees the same
  await page.reload();
  await count('1 event');
  await events.click();
  await page.waitForURL(`**${play.path}`);
  await page.getByRole('link', { name: 'Back to Explore' }).click();
  await count('1 event');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('searchbox', { name: 'Search' }).fill(`${city}`);
  await count('2 events');
  await events.filter({ hasText: song.name }).click();
  await page.waitForURL(`**${song.path}`);
});

test('an event leads back to the same place in the list', async ({ page }) => {
  const city = `Town ${randomUUID().slice(0, 8)}`;
  const { path } = await showOnSale({ name: 'Raga at Dawn', city });
  await page.setViewportSize({ width: 412, height: 500 });
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const event = page.getByRole('main').getByRole('listitem').getByRole('link', { name: /Raga at Dawn/ });
  // Until our font is there, a wider one can break a line above the list, and its place is measured too far down
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await event.evaluate((link) => link.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(100);
  // The way back is only known once the page has kept it
  await expect.poll(() => keptKeys(page)).toEqual(['kataar:explore']);
  await event.click();
  await page.waitForURL(`**${path}`);
  await page.getByRole('link', { name: 'Back to Explore' }).click();
  await expect(event).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, -1);
});

test('dates can be picked in any order and cleared again, and the keyboard stays with them', async ({ page }) => {
  await page.goto('/explore');
  await choose(page, 'When', 'Choose dates');
  await popupOpened(page);
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b20\b/ }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await expect(page).toHaveURL(/from=\d{4}-\d\d-10&to=\d{4}-\d\d-20/);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: /^Dates/ }).click();
  await popupOpened(page);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL('/explore');
  await page.keyboard.press('Escape');
  await expect(listNamed(page, 'When')).toBeFocused();
});

test('opening a list or a calendar leaves the page where it is', async ({ page }) => {
  await page.goto('/explore');
  // Before that a click does nothing yet, and a bare mouse does not wait
  await expect(page.getByText('Loading events')).toHaveCount(0);
  await page.addStyleTag({ content: 'main { padding-bottom: 200vh }' });
  const scrolled = () => page.evaluate(() => scrollY);
  const open = async (control: Locator) => {
    // A sheet needs a moment to leave
    await expect(page.locator('.drop')).toHaveCount(0);
    await page.evaluate(() => scrollTo({ top: 120, behavior: 'instant' }));
    const { x, y } = (await control.boundingBox())!;
    // Playwright's own click may scroll
    await page.mouse.click(x + 20, y + 20);
  };

  await open(listNamed(page, 'Price'));
  await expect(page.getByRole('option', { name: 'Any price' })).toBeVisible();
  expect(await scrolled()).toBe(120);
  await page.keyboard.press('End');
  await expect(page.getByRole('option').last()).toHaveAttribute('data-focused');
  expect(await scrolled()).toBe(120);
  await page.keyboard.press('Escape');

  await choose(page, 'When', 'Choose dates');
  await popupOpened(page);
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await open(page.getByRole('button', { name: /^Dates/ }));
  await expect(page.locator('.calendar-day:focus')).toBeVisible();
  expect(await scrolled()).toBe(120);
});

test('on a narrow phone the way to pay for held tickets stands under their name', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 1);
  await page.goto('/explore');
  const yours = page.getByRole('region', { name: 'Yours' });
  const name = (await yours.getByText(show.name).boundingBox())!;
  const pay = (await yours.getByRole('link', { name: 'Finish paying' }).boundingBox())!;
  expect(pay.y).toBeGreaterThan(name.y + name.height);
  expect(pay.x).toBeCloseTo(name.x, 0);
});
