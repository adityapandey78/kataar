import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page, test } from '@playwright/test';
import type { Discovery, EventCategory } from '@kataar/shared';
import { API_URL } from '@e2e/addresses';
import { canAnswer, fillWhenReady, holdBack, holdSeat, keptKeys, openEventSignedIn, popupOpened, sayInTitle, showOnSale, titleWord } from '@e2e/support';

test('anyone finds an event by place, kind, price and name, and comes back to the same list', async ({ page }) => {
  // Every other test puts events on sale too, so these two have a city of their own
  const city = `Town ${randomUUID().slice(0, 8)}`;
  const [song, play] = [await showOnSale({ name: 'Raga at Dawn', type: 'music-festivals', city }), await showOnSale({ name: 'Paper Crown', category: 'theatre', city, free: true })];
  const events = page.getByRole('main').getByRole('listitem').getByRole('link', { name: /Raga at Dawn|Paper Crown/ });
  const count = (words: string) => expect(page.getByRole('main').getByText(words, { exact: true })).toBeVisible();

  // The API keeps an answer for some seconds, and another test may just have asked the same
  await expect.poll(async () => (await page.request.get(`${API_URL}/v1/discover`)).text(), { timeout: 20_000 }).toContain(city);
  await page.goto('/explore');
  await sayInTitle(page, 'across India', city, city);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`What's on in ${city}, any day`);
  await expect(titleWord(page, city)).toBeFocused();
  await count('2 events, soonest first');
  await expect(events).toHaveCount(2);

  // Only what is on in this city, with how much of it
  await titleWord(page, "What's on").click();
  const kinds = (await popupOpened(page)).getByRole('option');
  await expect(kinds).toHaveText([/^All events/, /1 event$/, /1 event$/, /1 event$/]);
  await kinds.filter({ hasText: 'Music' }).click();
  await expect(page).toHaveTitle(new RegExp(`^Music in ${city}`));
  // It stands under Festivals, and is found here too
  await count('1 event');
  await expect(events).toHaveText(/Raga at Dawn/);
  await expect(events).toHaveText(/Music festival/);

  const filters = page.getByRole('button', { name: /^Filters/ });
  await filters.click();
  await popupOpened(page);
  await page.getByText('Free', { exact: true }).click();
  await page.getByRole('button', { name: 'Nothing with these' }).click();
  await expect(filters).toHaveAccessibleName('Filters, 1 set');
  await expect(page.getByRole('heading', { name: 'Nothing with these filters' })).toBeVisible();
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

  await page.getByRole('button', { name: 'Remove Free' }).click();
  await count('2 events, soonest first');
  // Two words that stand in different places: in what it is, and in where it is
  await page.goto('/explore');
  await fillWhenReady(page.getByRole('searchbox', { name: 'Search' }), `festival ${city.toLowerCase()}`);
  await page.keyboard.press('Enter');
  await count('1 event');
  await events.filter({ hasText: song.name }).click();
  await page.waitForURL(`**${song.path}`);
});

test('a city is found by its other names, and an empty list says where there is more', async ({ page }) => {
  const word = `Zither${randomUUID().slice(0, 8)}`;
  await showOnSale({ name: `${word} Night`, city: 'Bengaluru' });
  await page.goto(`/explore?${new URLSearchParams({ q: word, city: 'Kohima' })}`);
  await expect(page.getByRole('heading', { name: `Nothing for "${word}" in Kohima` })).toBeVisible();
  await expect(page.getByText('But 1 event in other cities.')).toBeVisible();
  // While the next answer is on its way, this one still says what was asked
  const answer = Promise.withResolvers<void>();
  await page.route(/\/explore[?/]/, async (route) => {
    await answer.promise;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Look in every city' }).click();
  await expect(titleWord(page, 'across India')).toBeVisible();
  await expect(page.getByRole('heading', { name: `Nothing for "${word}" in Kohima` })).toBeVisible();
  answer.resolve();
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(word) })).toBeVisible();

  await sayInTitle(page, 'across India', 'Bengaluru', 'bangalore');
  await expect(titleWord(page, 'Bengaluru')).toBeVisible();
  await page.waitForURL(`/explore/bengaluru?q=${word}`);
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(word) })).toBeVisible();
});

test('a city that nobody knows is not repeated in the title, which can take it away', async ({ page }) => {
  await page.goto('/explore?city=Atlantis');
  await expect(page.getByRole('heading', { name: 'We do not know this city yet' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('Atlantis');
  await sayInTitle(page, 'somewhere', 'Across India');
  await expect(page).toHaveURL(/\/explore$/);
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
  await sayInTitle(page, 'any day', 'Choose dates');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b20\b/ }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await expect(page).toHaveURL(/from=\d{4}-\d\d-10&to=\d{4}-\d\d-20/);
  await page.getByRole('button', { name: 'Done' }).click();

  // What was chosen comes first now, and it is still the same button
  await expect(titleWord(page, /^10 .* to 20 /)).toBeFocused();
  await page.keyboard.press('Enter');
  await popupOpened(page);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL('/explore');
  await page.keyboard.press('Escape');
  await expect(titleWord(page, 'any day')).toBeFocused();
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
    await page.evaluate(() => scrollTo({ top: 60, behavior: 'instant' }));
    const { x, y } = (await control.boundingBox())!;
    // Playwright's own click may scroll
    await page.mouse.click(x + 20, y + 20);
  };

  await open(titleWord(page, 'any day'));
  await expect(page.getByRole('option', { name: 'Any day' })).toBeVisible();
  expect(await scrolled()).toBe(60);
  await page.keyboard.press('End');
  await expect(page.getByRole('option').last()).toHaveAttribute('data-focused');
  expect(await scrolled()).toBe(60);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await open(titleWord(page, /^10 /));
  await expect(page.locator('.calendar-day:focus')).toBeVisible();
  expect(await scrolled()).toBe(60);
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

/** A town of its own, with one event of each of these kinds. */
async function townWith(page: Page, ...kinds: EventCategory[]): Promise<string> {
  const city = `Town ${randomUUID().slice(0, 8)}`;
  await Promise.all(kinds.map((category) => showOnSale({ category, city })));
  const counted = async () => ((await (await page.request.get(`${API_URL}/v1/discover?${new URLSearchParams({ city })}`)).json()) as Discovery).counts?.total;
  await expect.poll(counted, { timeout: 20_000 }).toBe(kinds.length);
  return city;
}
const kindsIn = (page: Page) => page.getByRole('navigation', { name: 'Kinds of events' }).getByRole('link');
const chosenKind = (page: Page) => kindsIn(page).and(page.locator('[aria-current=page]'));

test('every kind that is on stands in a row, a press away', async ({ page }) => {
  const city = await townWith(page, 'talk', 'music');
  const set = { q: 'Monsoon', city, from: '2030-01-15', to: '2030-01-15' };
  await page.goto(`/explore?${new URLSearchParams({ ...set, type: 'treks' })}`);
  await expect(kindsIn(page)).toHaveText(['All events', 'Music', 'Talks']);
  await expect(chosenKind(page)).toHaveCount(0);
  const talks = kindsIn(page).filter({ hasText: 'Talks' });
  const { pathname, searchParams } = new URL((await talks.getAttribute('href'))!, page.url());
  expect([pathname, Object.fromEntries(searchParams)]).toEqual(['/explore/talks', set]);
  // A list of a search is nothing for search engines
  await expect(talks).toHaveAttribute('rel', 'nofollow');

  // It shows before the answer is here, and nobody is told that another page opens
  await canAnswer(talks);
  const answer = await holdBack(page, /\/explore[?/]/);
  await talks.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Talks and poetry/);
  await expect(chosenKind(page)).toHaveText('Talks');
  await expect(page.locator('[data-going]')).toHaveCount(0);
  answer();
  await expect(page).toHaveURL(`${pathname}?${searchParams}`);
});

test('the row of kinds keeps the keyboard when only one kind is on', async ({ page }) => {
  await page.goto(`/explore/exhibitions?${new URLSearchParams({ city: await townWith(page, 'exhibition') })}`);
  const all = kindsIn(page).filter({ hasText: 'All events' });
  await canAnswer(all);
  await all.press('Enter');
  await expect(page).toHaveURL(/\/explore\?/);
  await expect(page.getByRole('main').locator('[data-looking]')).toHaveCount(0);
  await expect(all).toBeFocused();
});

test('the chosen kind is in sight, also at the end of the row on a phone', async ({ page }) => {
  await townWith(page, 'music', 'comedy', 'theatre', 'dance');
  const city = await townWith(page, 'exhibition');
  await page.goto(`/explore/exhibitions?${new URLSearchParams({ city })}`);
  await expect(kindsIn(page)).toHaveCount(2);
  // More kinds come before it now
  await sayInTitle(page, city, 'Across India');
  await expect.poll(() => kindsIn(page).count()).toBeGreaterThan(5);
  await expect(chosenKind(page)).toHaveText('Exhibitions');
  await expect(chosenKind(page)).toBeInViewport({ ratio: 1 });
  await expect(kindsIn(page).first()).not.toHaveAttribute('rel');

  await sayInTitle(page, 'Exhibitions', 'All events');
  await expect(chosenKind(page)).toHaveText('All events');
  await expect(chosenKind(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && scrollY === 0)).toBe(true);
});

const suggested = (page: Page) => page.getByRole('listbox', { name: 'Suggestions' });

test('while somebody types, kinds, cities and events are suggested, each a press away', async ({ page }) => {
  const word = `Zither${randomUUID().slice(0, 8)}`;
  const { path } = await showOnSale({ name: `${word} Night`, type: 'treks', city: 'Pune' });
  await page.goto('/explore?price=free');
  const box = page.getByRole('searchbox', { name: 'Search' });
  await fillWhenReady(box, 'trek pune');
  const treks = suggested(page).getByRole('option', { name: /^Treks and hikes in Pune/ });
  await expect(treks).toBeVisible();
  await expect(suggested(page).getByRole('option', { name: /^Pune/ })).toBeVisible();
  await expect(suggested(page).getByRole('option').last()).toHaveText('Search for "trek pune"');

  // Only the list goes away, and not what was typed
  await page.keyboard.press('Escape');
  await expect(suggested(page)).toHaveCount(0);
  await expect(box).toHaveValue('trek pune');
  await page.keyboard.press('ArrowDown');
  await expect(treks).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(treks).toHaveAttribute('data-focused');
  await expect(box).toBeFocused();
  await page.keyboard.press('Enter');
  // A new list, without what was set before
  await expect(page).toHaveURL('/explore/pune?type=treks');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treks and hikes in Pune, any day');
  await expect(box).toHaveValue('');
  await expect(suggested(page)).toHaveCount(0);
  // One step back, however many letters were typed
  await page.goBack();
  await expect(page).toHaveURL('/explore/free');
  await page.goForward();
  await sayInTitle(page, 'Treks and hikes', 'All events');
  await expect(page).toHaveURL('/explore/pune');

  await box.fill(word.toLowerCase());
  await suggested(page).getByRole('option', { name: new RegExp(`^${word} Night.*15 Jan.*Pune`) }).click();
  await page.waitForURL(`**${path}`);
});

test('a search goes away with its words, and Escape closes the list before it clears the box', async ({ page }) => {
  await page.goto('/explore/pune?q=zither');
  const box = page.getByRole('searchbox', { name: 'Search' });
  await canAnswer(box);
  await box.click();
  await expect(suggested(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(suggested(page)).toHaveCount(0);
  await expect(box).toHaveValue('zither');
  await page.keyboard.press('Escape');
  await expect(box).toHaveValue('');
  await expect(page).toHaveURL('/explore/pune');
  await expect(suggested(page)).toHaveCount(0);

  await box.fill('zither');
  await box.press('Enter');
  await expect(page).toHaveURL('/explore/pune?q=zither');
  await box.fill('');
  await expect(page).toHaveURL('/explore/pune');
});

test('without suggestions the search is still offered, and a late answer does not take the place of a newer one', async ({ page }) => {
  const asked = '**/v1/discover/suggestions?*';
  const options = suggested(page).getByRole('option');
  await page.route(asked, (route) => route.abort());
  await page.goto('/explore');
  const box = page.getByRole('searchbox', { name: 'Search' });
  await fillWhenReady(box, 'raga');
  await expect(options).toHaveText(['Search for "raga"']);
  await page.unroute(asked);

  const late = Promise.withResolvers<void>();
  await page.route(/suggestions\?q=comedy/, async (route) => {
    await late.promise;
    await route.continue();
  });
  const held = page.waitForRequest(/suggestions\?q=comedy/);
  await box.fill('comedy');
  const answered = (await held).response();
  await box.fill('trek');
  await expect(options.first()).toHaveText(/^Treks and hikes/);
  late.resolve();
  await answered;
  await expect(options.first()).toHaveText(/^Treks and hikes/);
});

test('on a phone the suggestions have all the room, and on a computer they hang under the box', async ({ page, isMobile }) => {
  await page.goto('/explore');
  const box = page.getByRole('searchbox', { name: 'Search' });
  await fillWhenReady(box, 'comedy');
  await expect(suggested(page).getByRole('option').first()).toBeVisible();
  const list = (await page.locator('.suggest').boundingBox())!;
  const field = (await box.boundingBox())!;
  expect(list.y).toBeGreaterThanOrEqual(field.y + field.height);
  if (isMobile) {
    const window = page.viewportSize()!;
    expect(field.y).toBeLessThan(20);
    expect(list.width).toBe(window.width);
    expect(list.y + list.height).toBeCloseTo(window.height, -1);
  } else {
    expect(list.width).toBeCloseTo(field.width, 0);
  }
  // Whatever stands behind it is not in the way
  await page.keyboard.press('Tab');
  await expect(suggested(page)).toHaveCount(0);
});

test('typed before the code of the page is there, it is still searched for', async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await scripts.promise;
    await route.continue();
  });
  await page.goto('/explore', { waitUntil: 'commit' });
  const box = page.getByRole('searchbox', { name: 'Search' });
  await box.fill('zither');
  scripts.resolve();
  await canAnswer(box);
  await expect(box).toHaveValue('zither');
  await box.press('Enter');
  await expect(page).toHaveURL('/explore?q=zither');
  await expect(page).toHaveTitle('Search across India | Kataar');
  await page.goBack();
  await expect(page).toHaveURL('/explore');
});

test('every list has one address, and an old link leads to it', async ({ page, request }) => {
  const opened = await page.goto('/explore?city=bangalore&category=comedy&when=weekend');
  expect(new URL(page.url()).pathname).toBe('/explore/bengaluru/comedy/this-weekend');
  expect((await opened!.request().redirectedFrom()!.response())!.status()).toBe(308);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comedy in Bengaluru, this weekend');
  // Finer than anybody searches for
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await titleWord(page, 'this weekend').click();
  await (await popupOpened(page)).getByRole('option', { name: 'Any day' }).click();
  await expect(page).toHaveURL('/explore/bengaluru/comedy');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/explore\/bengaluru\/comedy$/);
  await page.goBack();
  await expect(titleWord(page, 'this weekend')).toBeVisible();

  for (const nowhere of ['/explore/atlantis', '/explore/pune/goa']) expect((await request.get(nowhere)).status()).toBe(404);
});

test('search engines find an event with its date and price, and nothing that is private', async ({ page, request }) => {
  const { path, name } = await showOnSale({ name: 'Raga at Dawn', city: 'Pune' });
  await page.goto(path);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as Record<string, unknown>;
  expect(data).toMatchObject({ '@type': 'Event', name, startDate: '2030-01-15T20:00:00+05:30', url: new URL(path, page.url()).href, offers: { priceCurrency: 'INR' } });
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${path}$`));
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /15 Jan.*8:00 pm\. Rang Bhavan, Pune\. From ₹/);

  // The API keeps its answer for some seconds
  const sitemap = async () => (await request.get('/sitemap.xml')).text();
  await expect.poll(sitemap, { timeout: 20_000 }).toContain(`${path}</loc>`);
  for (const other of ['/explore', path.split('/events/')[0]]) expect(await sitemap()).toContain(`${other}</loc>`);
  await page.goto('/explore');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/explore$/);
  await expect(page.locator('meta[name=robots]')).toHaveCount(0);

  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('/sitemap.xml');
  for (const own of ['/dashboard/', '/tickets$', '/*/checkout/', '/*/tickets']) expect(robots).toContain(`Disallow: ${own}\n`);
  // A store may be called "tickets-in-goa"
  expect(robots).not.toMatch(/^Disallow: \/(tickets)?$/m);
});
