import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { type Discovery, type EventCategory, indiaDay, weekendOf } from '@kataar/shared';
import { API_URL } from '@e2e/addresses';
import {
  waitUntilInteractive,
  fillWhenReady,
  holdBackRequests,
  holdSeat,
  listKeptKeys,
  openEventSignedIn,
  waitForPopup,
  changeTitleWord,
  createShowOnSale,
  findTitleWord,
  fitsNarrowPhone,
} from '@e2e/support';

/** Every other test puts events on sale too, and Explore shows them all. */
const own = (name: string) => `${name} ${randomUUID().slice(0, 8)}`;
const list = (page: Page) => page.getByRole('region', { name: 'Everything, by date' });
const listIsHere = (page: Page) =>
  expect(page.getByRole('main').locator('[data-looking]')).toHaveCount(0);

test('anyone finds an event by place, kind, price and name, and comes back to the same list', async ({
  page,
}) => {
  const city = own('Town');
  const talks = Array.from({ length: 9 }, (_, day) => ({
    name: `Evening ${day}`,
    startsAt: `2030-02-0${day + 1}T14:30:00.000Z`,
  }));
  const [song, play] = await Promise.all([
    createShowOnSale({ name: 'Raga at Dawn', type: 'music-festivals', city }),
    createShowOnSale({ name: 'Paper Crown', category: 'theatre', city, free: true }),
    createShowOnSale({
      name: 'Evening',
      category: 'talk',
      city,
      startsAt: '2030-02-10T14:30:00.000Z',
      otherEvents: talks,
    }),
  ]);
  const events = list(page).getByRole('link', { name: /Raga at Dawn|Paper Crown/ });
  const count = (words: string) =>
    expect(page.getByRole('main').getByText(words, { exact: true })).toBeVisible();

  // The API keeps an answer for some seconds, and another test may just have asked for the same one. The shelves above the list are an
  // answer of their own, so it is the list of cities that has to have it.
  await expect
    .poll(async () => (await page.request.get('/explore')).text(), { timeout: 20_000 })
    .toContain(`\\"name\\":\\"${city}\\"`);
  await page.goto('/explore');
  await changeTitleWord(page, 'across India', city, city);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`What's on in ${city}, any day`);
  await expect(findTitleWord(page, city)).toBeFocused();
  await count('12 events, soonest first');
  await expect(events).toHaveCount(2);

  const filters = page.getByRole('button', { name: /^Filters/ });
  await filters.click();
  await (await waitForPopup(page)).getByText('Free', { exact: true }).click();
  await page.getByRole('button', { name: 'Show 1 event' }).click();
  await expect(filters).toHaveAccessibleName('Filters, 1 set');
  await count('1 event');
  await expect(events).toHaveText(/Paper Crown/);
  await page.getByRole('button', { name: 'Remove Free' }).click();
  await count('12 events, soonest first');

  await findTitleWord(page, "What's on").click();
  const kinds = (await waitForPopup(page)).getByRole('option');
  await expect(kinds).toHaveText([/^All events/, /10 events$/, /1 event$/, /1 event$/, /1 event$/]);
  await kinds.filter({ hasText: 'Music' }).click();
  await expect(page).toHaveTitle(new RegExp(`^Music in ${city}`));
  await count('1 event');
  await expect(events).toHaveText(/Raga at Dawn/);
  await expect(events).toHaveText(/Music festival/);

  // One event needs no filters, unless the address has one
  await expect(filters).toHaveCount(0);
  await page.goto(`/explore/music?${new URLSearchParams({ city, price: 'free' })}`);
  await expect(page.getByRole('heading', { name: 'Nothing with these filters' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Music' }).click();
  await count('1 event');
  await expect(events).toHaveText(/Paper Crown/);

  await page.reload();
  await count('1 event');
  await events.click();
  await page.waitForURL(`**${play.path}`);
  await page.getByRole('link', { name: 'Back to Explore' }).click();
  await count('1 event');

  await page.getByRole('button', { name: 'Remove Free' }).click();
  await count('12 events, soonest first');
  await page.goto('/explore');
  await fillWhenReady(
    page.getByRole('searchbox', { name: 'Search' }),
    `festival ${city.toLowerCase()}`,
  );
  await page.keyboard.press('Enter');
  await count('1 event');
  await events.filter({ hasText: song.name }).click();
  await page.waitForURL(`**${song.path}`);
});

test('a city is found by its other names, and an empty list says where there is more', async ({
  page,
}) => {
  const word = `Zither${randomUUID().slice(0, 8)}`;
  await createShowOnSale({ name: `${word} Night`, city: 'Bengaluru' });
  await page.goto(`/explore?${new URLSearchParams({ q: word, city: 'Kohima' })}`);
  await expect(
    page.getByRole('heading', { name: `Nothing for "${word}" in Kohima` }),
  ).toBeVisible();
  await expect(page.getByText('But 1 event in other cities.')).toBeVisible();
  // While the next answer is on its way, this one still says what was asked
  const answer = Promise.withResolvers<void>();
  await page.route(/\/explore[?/]/, async (route) => {
    await answer.promise;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Look in every city' }).click();
  await expect(findTitleWord(page, 'across India')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: `Nothing for "${word}" in Kohima` }),
  ).toBeVisible();
  answer.resolve();
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(word) })).toBeVisible();

  await changeTitleWord(page, 'across India', 'Bengaluru', 'bangalore');
  await expect(findTitleWord(page, 'Bengaluru')).toBeVisible();
  await page.waitForURL(`/explore/bengaluru?q=${word}`);
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(word) })).toBeVisible();
});

test('a city that nobody knows is not repeated in the title, which can take it away', async ({
  page,
}) => {
  await page.goto('/explore?city=Atlantis');
  await expect(page.getByRole('heading', { name: 'We do not know this city yet' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('Atlantis');
  await changeTitleWord(page, 'somewhere', 'Across India');
  await expect(page).toHaveURL(/\/explore$/);
});

test('an event leads back to the same place in the list', async ({ page }) => {
  const city = own('Town');
  const { name, path } = await createShowOnSale({ name: own('Way Back'), city });
  await page.setViewportSize({ width: 412, height: 500 });
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const event = page.getByRole('main').getByRole('link', { name });
  // Until our font is there, a wider one can break a line above the list, and its place is measured too far down
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await event.evaluate((link) => link.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(100);
  // The way back is only known once the page has kept it
  await expect.poll(() => listKeptKeys(page)).toEqual(['kataar:explore']);
  await event.click();
  await page.waitForURL(`**${path}`);
  await page.getByRole('link', { name: 'Back to Explore' }).click();
  await expect(event).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, -1);
});

test('dates can be picked in any order and cleared again, and the keyboard stays with them', async ({
  page,
}) => {
  await page.goto('/explore');
  await changeTitleWord(page, 'any day', 'Choose dates');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b20\b/ }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await expect(page).toHaveURL(/from=\d{4}-\d\d-10&to=\d{4}-\d\d-20/);
  await page.getByRole('button', { name: 'Done' }).click();

  await expect(findTitleWord(page, /^10 .* to 20 /)).toBeFocused();
  await page.keyboard.press('Enter');
  await waitForPopup(page);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page).toHaveURL('/explore');
  await page.keyboard.press('Escape');
  await expect(findTitleWord(page, 'any day')).toBeFocused();
});

test('opening a list or a calendar leaves the page where it is', async ({ page }) => {
  await page.goto('/explore');
  await expect(page.getByText('Loading events')).toHaveCount(0);
  // After a press that comes before it, the keyboard is in the list, but not on an entry of it
  await waitUntilInteractive(findTitleWord(page, 'any day'));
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

  await open(findTitleWord(page, 'any day'));
  // The keyboard moves into the list a moment after it opens
  await expect(page.getByRole('option', { name: 'Any day' })).toBeFocused();
  expect(await scrolled()).toBe(60);
  await page.keyboard.press('End');
  await expect(page.getByRole('option').last()).toHaveAttribute('data-focused');
  expect(await scrolled()).toBe(60);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await open(findTitleWord(page, /^10 /));
  await expect(page.locator('.calendar-day:focus')).toBeVisible();
  expect(await scrolled()).toBe(60);
});

test('on a narrow phone the way to pay for held tickets stands under their name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const show = await createShowOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 1);
  await page.goto('/explore');
  const yours = page.getByRole('region', { name: 'Yours' });
  const name = (await yours.getByText(show.name).boundingBox())!;
  const pay = (await yours.getByRole('link', { name: 'Finish paying' }).boundingBox())!;
  expect(pay.y).toBeGreaterThan(name.y + name.height);
  expect(pay.x).toBeCloseTo(name.x, 0);
});

const townWith = async (page: Page, ...kinds: EventCategory[]): Promise<string> => {
  const city = own('Town');
  await Promise.all(kinds.map((category) => createShowOnSale({ category, city })));
  const counted = async () =>
    (
      (await (
        await page.request.get(`${API_URL}/v1/discover?${new URLSearchParams({ city })}`)
      ).json()) as Discovery
    ).counts?.total;
  await expect.poll(counted, { timeout: 20_000 }).toBe(kinds.length);
  return city;
};
const kindsIn = (page: Page) =>
  page.getByRole('navigation', { name: 'Kinds of events' }).getByRole('link');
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

  await waitUntilInteractive(talks);
  const answer = await holdBackRequests(page, /\/explore[?/]/);
  await talks.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Talks and poetry/);
  await expect(chosenKind(page)).toHaveText('Talks');
  await expect(page.locator('[data-going]')).toHaveCount(0);
  answer();
  await expect(page).toHaveURL(`${pathname}?${searchParams}`);
});

test('the row of kinds keeps the keyboard when only one kind is on', async ({ page }) => {
  const [large, small] = [own('Town'), await townWith(page, 'exhibition')];
  await createShowOnSale({
    category: 'exhibition',
    city: large,
    otherEvents: Array.from({ length: 7 }, (_, nth) => ({ name: `Room ${nth}` })),
  });
  const all = kindsIn(page).filter({ hasText: 'All events' });
  const seeAll = async (city: string) => {
    await page.goto(`/explore/exhibitions?${new URLSearchParams({ city })}`);
    await waitUntilInteractive(all);
    await all.press('Enter');
    await expect(page).toHaveURL(/\/explore\?/);
    await listIsHere(page);
  };
  await seeAll(large);
  await expect(all).toBeFocused();
  await seeAll(small);
  await expect(all).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('a city with a few events opens with the next one, and goes on with other cities', async ({
  page,
}) => {
  const [city, ...others] = Array.from({ length: 5 }, () => own('Town')) as [string, ...string[]];
  const dawn = own('Raga at Dawn');
  const [show] = await Promise.all([
    createShowOnSale({
      name: dawn,
      city,
      otherEvents: [{ name: 'Raga at Dusk', startsAt: '2030-01-19T13:30:00.000Z' }],
    }),
    ...others.map((other) => createShowOnSale({ city: other })),
  ]);
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`What's on in ${city}`);
  await expect(
    page.getByText(`2 events in ${city}, soonest first. More from other cities below.`),
  ).toBeVisible();
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(kindsIn(page)).toHaveCount(0);
  const next = page.getByRole('main').getByRole('link', { name: dawn });
  await expect(next).toHaveCount(1);
  await expect(next).toContainText('Tickets from ₹');
  await expect(
    page.getByRole('heading', { level: 3, name: /19\s*Saturday\s*January/ }),
  ).toBeVisible();
  await expect(list(page).getByRole('link', { name: /Raga at Dusk/ })).toContainText('7:00 pm');

  await expect(page.getByRole('heading', { name: 'Elsewhere in India' })).toBeVisible();
  await next.click();
  await page.waitForURL(`**${show!.path}`);
  await page.goBack();
  await page.getByRole('link', { name: 'See every city' }).click();
  await expect(page).toHaveURL('/explore');
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible();
});

test('a town has a section for each reason to go out, no event stands in two of them, and all lead to their list', async ({
  page,
  isMobile,
}) => {
  const city = own('Town');
  const kinds = [
    { type: 'garba', name: 'Circle' },
    { type: 'stand-up', name: 'Joke' },
    { type: 'poetry-and-storytelling', name: 'Word' },
    { type: 'plays', name: 'Play' },
  ] as const;
  const day = (nth: number) => `2030-01-1${nth}T14:30:00.000Z`;
  await Promise.all(
    kinds.map(({ type, name }, nth) =>
      createShowOnSale({
        city,
        type,
        free: true,
        name: `${name} 0`,
        startsAt: day(nth),
        visit: { forChildren: true },
        otherEvents: [1, 2].map((other) => ({ name: `${name} ${other}`, startsAt: day(nth + 4) })),
      }),
    ),
  );
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const section = (name: string) => page.getByRole('region', { name });
  const namesIn = (name: string) => section(name).getByRole('heading', { level: 3 });
  await expect(namesIn('For children')).toHaveCount(5);
  // A phone leaves the last ones to "See all"
  const cheap = section('Under ₹500').getByRole('link', { name: /^Free, / });
  await expect(cheap).toHaveCount(isMobile ? 4 : 6);
  const shown = [
    ...(await namesIn('For children').allTextContents()),
    ...(await namesIn('Under ₹500').allTextContents()),
  ];
  expect(new Set(shown).size).toBe(shown.length);
  const titles = page.getByRole('main').getByRole('heading', { level: 2 });
  const known = ['Under ₹500', 'By kind', 'For children', 'Everything, by date'];
  const inOrder = (await titles.allTextContents()).filter((title) => known.includes(title));
  expect(inOrder).toEqual(known);
  await fitsNarrowPhone(page);

  await section('By kind').getByRole('link', { name: 'Plays 3 events' }).click();
  await expect(page).toHaveURL(/type=plays/);
  await expect(page.getByText('3 events, soonest first')).toBeVisible();
  await page.goBack();
  await section('Under ₹500').getByRole('link', { name: 'See all Under ₹500' }).click();
  await expect(page.getByText('12 events, soonest first')).toBeVisible();
  await expect(page).toHaveURL(/price=500/);
  await expect(section('Under ₹500')).toHaveCount(0);

  await page.goBack();
  await page.getByRole('link', { name: 'Everything, by date' }).first().click();
  await expect(page.getByRole('heading', { name: 'Everything, by date' })).toBeInViewport();
});

test('the header leads to the organizers whoever is not signed in, and leads nobody away who is paying', async ({
  page,
  isMobile,
}) => {
  const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  const sell = links.filter({ hasText: 'Sell tickets' });
  await page.goto('/explore');
  // A phone has no room for it, and its footer has the same link
  await expect(sell).toHaveCount(isMobile ? 0 : 1);
  await expect(links.filter({ hasText: 'Explore' })).toHaveAttribute('aria-current', 'page');

  const show = await createShowOnSale({ free: true });
  await openEventSignedIn(page, show);
  await page.goto('/explore');
  // No "Sell tickets" for somebody who is signed in
  await expect(links.filter({ hasText: /tickets/i })).toHaveText(/^My tickets$/i);
  await page.goto(show.path);
  await holdSeat(page, 'A', 1);
  await expect(page.getByRole('button', { name: 'Get tickets' })).toBeVisible();
  await expect(links).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link')).toHaveText('Ticketing by Kataar');
});

test('a larger city opens with the weekend, and a full day leads to a list of its own', async ({
  page,
}) => {
  const city = own('Town');
  const day = weekendOf(indiaDay(Date.now())).at(-1)!;
  test.skip(
    Date.now() > Date.parse(`${day}T18:15:00.000Z`),
    'This weekend is over in a quarter of an hour',
  );
  const sunday = (nth: number) => ({
    name: `Sunday ${nth}`,
    startsAt: `${day}T18:2${nth}:00.000Z`,
  });
  await Promise.all([
    createShowOnSale({ ...sunday(0), city, otherEvents: [1, 2, 3].map(sunday) }),
    createShowOnSale({
      ...sunday(4),
      city,
      otherEvents: [
        ...[5, 6].map(sunday),
        { name: 'Much Later', startsAt: '2030-01-19T13:30:00.000Z' },
      ],
    }),
  ]);
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const sundays = (within: Locator) => within.getByRole('link', { name: /Sunday \d/ });
  // Two of each organizer on the shelf, and six of the day in the list
  await expect(sundays(page.getByRole('region', { name: 'This weekend' }))).toHaveCount(4);
  await expect(sundays(list(page))).toHaveCount(6);
  const weekend = page.getByRole('link', { name: 'See all 7 This weekend' });
  await waitUntilInteractive(weekend);
  await weekend.press('Enter');
  await expect(page).toHaveURL(/\/explore\/this-weekend\?/);
  await expect(page.getByRole('region', { name: 'This weekend' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText('7 events, soonest first')).toBeVisible();

  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  await page.getByRole('link', { name: /^See all 7 (today|tomorrow|on Sunday)$/ }).click();
  await expect(page.getByText('7 events, soonest first')).toBeVisible();
  await expect(sundays(list(page))).toHaveCount(7);
  await expect(list(page).getByRole('link', { name: /Much Later/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'How we order events' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How we order events');
});

test('a category with enough of two types offers them as words, under its own drawing', async ({
  page,
}) => {
  const city = own('Town');
  const three = (name: string) => [1, 2].map((nth) => ({ name: `${name} ${nth}` }));
  await Promise.all([
    createShowOnSale({ name: 'Ridge', type: 'treks', city, otherEvents: three('Ridge') }),
    createShowOnSale({ name: 'Tent', type: 'camping', city, otherEvents: three('Tent') }),
    createShowOnSale({ name: 'Nobody Asked', type: 'stand-up', city }),
  ]);
  await page.goto(`/explore/outdoors?${new URLSearchParams({ city })}`);
  const types = page.getByRole('navigation', { name: 'Types' }).getByRole('link');
  await expect(types).toHaveCount(3);
  await expect(types.first()).toHaveAttribute('aria-current', 'page');
  const treks = types.filter({ hasText: 'Treks and hikes' });
  await waitUntilInteractive(treks);
  await treks.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Treks and hikes near ${city}, any day`,
  );
  await expect(page.getByText('3 events, soonest first')).toBeVisible();
  await expect(types).toHaveCount(3);
  await expect(treks).toBeFocused();
  await types.first().click();
  await expect(page).toHaveURL(/\/explore\/outdoors\?/);
});

test('the drawing of a category comes stroke by stroke, once, and stands still for whoever wants no motion', async ({
  page,
}) => {
  await createShowOnSale({ name: 'Grin', type: 'stand-up' });
  const strokes = page.locator('.explore-drawing svg:visible rect');
  const moving = () =>
    strokes.evaluateAll((all) => all.filter((stroke) => stroke.getAnimations().length > 0).length);
  await page.goto('/explore/comedy');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Comedy/);
  await expect(page.locator('.explore-drawing[data-waiting]')).toHaveCount(0);
  await expect.poll(moving).toBe(0);
  expect(await strokes.count()).toBeGreaterThan(50);
  expect(
    await strokes.evaluateAll((all) =>
      all.every((stroke) => getComputedStyle(stroke).opacity === '1'),
    ),
  ).toBe(true);

  // A filter is no reason to smile again
  const smile = await strokes.first().elementHandle();
  await changeTitleWord(page, 'any day', 'This weekend');
  await expect(page).toHaveURL(/\/explore\/comedy\/this-weekend$/);
  await expect(page.locator('[data-looking]')).toHaveCount(0);
  expect(await smile!.evaluate((stroke) => stroke.isConnected)).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/explore/comedy');
  await expect(strokes.first()).toBeVisible();
  expect(await moving()).toBe(0);
});

test('more pages of a long list are still there after a look at an event', async ({ page }) => {
  const city = own('Town');
  const evening = (nth: number) => ({
    name: `Evening ${nth}`,
    startsAt: new Date(Date.UTC(2030, 1, 1 + nth, 14, 30)).toISOString(),
  });
  await createShowOnSale({
    ...evening(0),
    city,
    free: true,
    otherEvents: Array.from({ length: 27 }, (_, nth) => evening(nth + 1)),
  });
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const evenings = list(page).getByRole('link', { name: /Evening \d/ });
  await expect(evenings).toHaveCount(24);
  await evenings.last().scrollIntoViewIfNeeded();
  await expect(evenings).toHaveCount(28);
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  await evenings.last().click();
  await page.waitForURL('**/events/*');
  const again: string[] = [];
  page.on(
    'request',
    (request) => request.url().includes('/v1/discover?') && again.push(request.url()),
  );
  await page.goBack();
  await expect(evenings).toHaveCount(28);
  await expect(evenings.last()).toBeInViewport();
  expect(again).toEqual([]);
  await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
  await expect(page.getByRole('contentinfo')).toBeInViewport();
});

test('of what runs for weeks a few are shown, with a way to the rest', async ({ page }) => {
  const city = own('Town');
  const weeks = {
    startsAt: '2030-02-01T04:30:00.000Z',
    endsAt: '2030-03-20T12:30:00.000Z',
    salesEndAt: '2030-03-20T12:30:00.000Z',
  };
  await createShowOnSale({
    name: 'Opening Night',
    city,
    free: true,
    startsAt: '2030-02-10T14:30:00.000Z',
    otherEvents: Array.from({ length: 7 }, (_, nth) => ({ name: `Room ${nth}`, ...weeks })),
  });
  await page.goto(
    `/explore?${new URLSearchParams({ city, from: '2030-02-10', to: '2030-02-12' })}`,
  );
  const rooms = list(page).getByRole('link', { name: /Room \d/ });
  await expect(rooms).toHaveCount(6);
  await page.getByRole('link', { name: 'See what else is on' }).click();
  await expect(page.getByText('8 events, soonest first')).toBeVisible();
  await expect(rooms).toHaveCount(7);
});

test('the chosen kind is in sight, also at the end of the row on a phone', async ({ page }) => {
  await townWith(page, 'music', 'comedy', 'theatre', 'dance');
  const city = await townWith(page, 'exhibition');
  await page.goto(`/explore/exhibitions?${new URLSearchParams({ city })}`);
  await expect(kindsIn(page)).toHaveCount(2);
  await changeTitleWord(page, city, 'Across India');
  await expect.poll(() => kindsIn(page).count()).toBeGreaterThan(5);
  await expect(chosenKind(page)).toHaveText('Exhibitions');
  await expect(chosenKind(page)).toBeInViewport({ ratio: 1 });
  await expect(kindsIn(page).first()).not.toHaveAttribute('rel');

  await changeTitleWord(page, 'Exhibitions', 'All events');
  await expect(chosenKind(page)).toHaveText('All events');
  await expect(chosenKind(page)).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && scrollY === 0),
  ).toBe(true);
});

const suggested = (page: Page) => page.getByRole('listbox', { name: 'Suggestions' });

test('while somebody types, kinds, cities and events are suggested, each a press away', async ({
  page,
}) => {
  const word = `Zither${randomUUID().slice(0, 8)}`;
  const { path } = await createShowOnSale({
    name: `${word} Night`,
    type: 'treks',
    city: 'Pune',
    otherEvents: Array.from({ length: 7 }, (_, nth) => ({ name: `Hill ${nth}` })),
  });
  await page.goto('/explore?price=free');
  const box = page.getByRole('searchbox', { name: 'Search' });
  await fillWhenReady(box, 'trek pune');
  const treks = suggested(page).getByRole('option', { name: /^Treks and hikes in Pune/ });
  await expect(treks).toBeVisible();
  await expect(suggested(page).getByRole('option', { name: /^Pune/ })).toBeVisible();
  await expect(suggested(page).getByRole('option').last()).toHaveText('Search for "trek pune"');

  await page.keyboard.press('Escape');
  await expect(suggested(page)).toHaveCount(0);
  await expect(box).toHaveValue('trek pune');
  await page.keyboard.press('ArrowDown');
  await expect(treks).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(treks).toHaveAttribute('data-focused');
  await expect(box).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore/pune?type=treks');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Treks and hikes near Pune, any day',
  );
  await expect(box).toHaveValue('');
  await expect(suggested(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/explore/free');
  await page.goForward();
  await changeTitleWord(page, 'Treks and hikes', 'All events');
  await expect(page).toHaveURL('/explore/pune');

  await box.fill(word.toLowerCase());
  await suggested(page)
    .getByRole('option', { name: new RegExp(`^${word} Night.*15 Jan.*Pune`) })
    .click();
  await page.waitForURL(`**${path}`);
});

test('a search goes away with its words, and Escape closes the list before it clears the box', async ({
  page,
}) => {
  const city = await townWith(page, 'talk');
  const [there, searched] = [
    `/explore?${new URLSearchParams({ city })}`,
    `/explore?${new URLSearchParams({ q: 'zither', city })}`,
  ];
  await page.goto(searched);
  const box = page.getByRole('searchbox', { name: 'Search' });
  await waitUntilInteractive(box);
  await box.click();
  await expect(suggested(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(suggested(page)).toHaveCount(0);
  await expect(box).toHaveValue('zither');
  await page.keyboard.press('Escape');
  await expect(box).toHaveValue('');
  await expect(page).toHaveURL(there);
  await expect(suggested(page)).toHaveCount(0);

  await box.fill('zither');
  await box.press('Enter');
  await expect(page).toHaveURL(searched);
  await box.fill('');
  await expect(page).toHaveURL(there);
  await listIsHere(page);
  await expect(box).toBeFocused();
});

test('without suggestions the search is still offered, and a late answer does not take the place of a newer one', async ({
  page,
}) => {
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

test('on a phone the suggestions have all the room, and on a computer they hang under the box', async ({
  page,
  isMobile,
}) => {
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
  await waitUntilInteractive(box);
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Comedy in Bengaluru, this weekend',
  );
  // Finer than anybody searches for
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await findTitleWord(page, 'this weekend').click();
  await (await waitForPopup(page)).getByRole('option', { name: 'Any day' }).click();
  await expect(page).toHaveURL('/explore/bengaluru/comedy');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    /\/explore\/bengaluru\/comedy$/,
  );
  await page.goBack();
  await expect(findTitleWord(page, 'this weekend')).toBeVisible();

  for (const nowhere of ['/explore/atlantis', '/explore/pune/goa']) {
    expect((await request.get(nowhere)).status()).toBe(404);
  }
});

test('search engines find an event with its date and price, and nothing that is private', async ({
  page,
  request,
}) => {
  const { path, name } = await createShowOnSale({ name: 'Raga at Dawn', city: 'Pune' });
  await page.goto(path);
  const data = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  ) as Record<string, unknown>;
  expect(data).toMatchObject({
    '@type': 'Event',
    name,
    startDate: '2030-01-15T20:00:00+05:30',
    url: new URL(path, page.url()).href,
    offers: { priceCurrency: 'INR' },
  });
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${path}$`));
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    /15 Jan.*8:00 pm\. Rang Bhavan, Pune\. From ₹/,
  );

  // The API keeps its answer for some seconds
  const sitemap = async () => (await request.get('/sitemap.xml')).text();
  await expect.poll(sitemap, { timeout: 20_000 }).toContain(`${path}</loc>`);
  for (const other of ['/explore', path.split('/events/')[0]]) {
    expect(await sitemap()).toContain(`${other}</loc>`);
  }
  await page.goto('/explore');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/explore$/);
  await expect(page.locator('meta[name=robots]')).toHaveCount(0);
  // The demo without a server keeps them away with this
  expect((await request.get(path)).headers()).not.toHaveProperty('x-robots-tag');

  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('/sitemap.xml');
  for (const own of ['/dashboard/', '/tickets$', '/*/checkout/', '/*/tickets']) {
    expect(robots).toContain(`Disallow: ${own}\n`);
  }
  // A store may be called "tickets-in-goa"
  expect(robots).not.toMatch(/^Disallow: \/(tickets)?$/m);
});
