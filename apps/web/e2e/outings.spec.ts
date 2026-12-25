import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import {
  canAnswer,
  choose,
  chooseDay,
  holdBackCode,
  kataarDecides,
  openDashboard,
  popupOpened,
  showNewTicket,
  showOnSale,
  signInFromHere,
  titleWord,
} from '@e2e/support';

// What people take part in or drop in to: its questions, the pages Outdoors and Festivals, filters, and what a person at Kataar picks

/** Every other test puts events on sale too. A place that only this one knows has its own lists. */
const own = (name: string) => `${name} ${randomUUID().slice(0, 8)}`;
const explore = (path: string, query: Record<string, string>) =>
  `/explore${path}?${new URLSearchParams(query)}`;
const results = (page: Page) => page.locator('.explore-results');
const theirDays = (page: Page) => results(page).getByRole('heading', { level: 3 });

/** The narrowest phone that people still use. Nothing may stand beyond its edge. */
const fitsNarrowPhone = async (page: Page) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
};

/** From the page of a free event to its ticket. */
const getOneOfTheFloor = async (page: Page) => {
  await page
    .getByRole('group', { name: 'Tickets for Floor' })
    .getByRole('button', { name: 'One more' })
    .click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await page.waitForURL('**/checkout/**');
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await showNewTicket(page);
};

test('a trek says whether somebody can come along: on its card, on its page and on the ticket', async ({
  page,
}) => {
  const city = own('Hills');
  const trek = await showOnSale({
    free: true,
    name: 'Lantern Fort',
    type: 'treks',
    city,
    startsAt: '2030-01-19T00:00:00.000Z',
    endsAt: '2030-01-19T12:30:00.000Z',
    visit: {
      level: 'fitness',
      included: ['guide', 'breakfast'],
      notIncluded: ['the bus'],
      bring: ['2 litres of water', 'shoes with grip'],
      weather: 'may_move',
    },
  });
  await showOnSale({
    free: true,
    name: 'Easy Walk',
    type: 'nature-walks',
    city,
    startsAt: '2030-01-20T01:00:00.000Z',
    visit: { level: 'everyone', weather: 'goes_ahead' },
  });
  // Says nothing yet, so it stands everywhere but here
  const silent = await showOnSale({
    free: true,
    name: 'Silent Hill',
    type: 'treks',
    city,
    startsAt: '2030-01-20T00:00:00.000Z',
    visit: {},
  });

  await page.goto(explore('/outdoors', { city }));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Outdoor activities near ${city}, any day`,
  );
  const cards = results(page).getByRole('link');
  await expect(cards).toHaveText([/Lantern Fort/, /Easy Walk/]);
  // Both days of a weekend stand under it
  await expect(theirDays(page)).toHaveText(/^19Weekend.*Sat 19 and Sun 20 Jan/);
  await expect(cards.first()).toContainText('Needs fitness');
  await expect(cards.first()).toContainText(`Meet at Rang Bhavan, ${city}, 5:30 am`);
  await fitsNarrowPhone(page);

  // With the keyboard, which stays on the level
  const hard = page
    .getByRole('group', { name: 'How hard' })
    .getByRole('button', { name: 'Needs fitness' });
  await canAnswer(hard);
  await hard.press('Enter');
  await expect(hard).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/come only if you exercise every week/)).toBeVisible();
  await expect(cards).toHaveText([/Lantern Fort/]);
  await expect(page).toHaveURL(/level=fitness/);
  await expect(hard).toBeFocused();
  const release = await holdBackCode(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(hard).toHaveAttribute('aria-pressed', 'true');
  // A level that nothing here has is a dead end with a way out. Pressed before the page can answer
  await page
    .getByRole('group', { name: 'How hard' })
    .getByRole('button', { name: 'Needs experience' })
    .click();
  release();
  await expect(page.getByText('Nothing with these filters')).toBeVisible();
  await expect(cards).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove Needs experience' }).press('Enter');
  await expect(cards).toHaveText([/Lantern Fort/, /Easy Walk/]);
  await expect(page).not.toHaveURL(/level=/);

  // The one that says nothing is found where the city's events are, and nothing on it is made up
  await page.goto(explore('', { city }));
  const card = results(page).getByRole('link', { name: /Silent Hill/ });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText(/Easy|Needs/);
  await page.goto(silent.path);
  await expect(page.getByRole('region', { name: 'Good to know' })).toContainText(
    '5:30 am. We leave on time.',
  );
  for (const nobodySaid of ['How hard', 'Back by', 'If the weather is bad']) {
    await expect(page.getByText(nobodySaid, { exact: true })).toHaveCount(0);
  }
  await fitsNarrowPhone(page);

  await page.goto(explore('/outdoors', { city }));
  await cards.filter({ hasText: 'Lantern Fort' }).click();
  await page.waitForURL(`**${trek.path}`);
  await expect(page.getByText(/Ask your doctor and the organizer before you book/)).toBeVisible();
  const know = page.getByRole('region', { name: 'Good to know' });
  await expect(know.getByText('Meet at', { exact: true })).toBeVisible();
  for (const fact of [
    '5:30 am. We leave on time.',
    'About 6:00 pm, at the meeting point',
    'guide, breakfast',
    'the bus',
    '2 litres of water, shoes with grip',
    'May move to another date',
  ]) {
    await expect(know).toContainText(fact);
  }
  await fitsNarrowPhone(page);

  await signInFromHere(page);
  await getOneOfTheFloor(page);
  await expect(page.getByText('2 litres of water, shoes with grip')).toBeVisible();
  await expect(page.getByText('About 6:00 pm, at the meeting point')).toBeVisible();
  await expect(page.getByText('Meet at', { exact: true }).first()).toBeVisible();
  await fitsNarrowPhone(page);
});

test('an exhibition says when it is open, and that one ticket is one visit', async ({ page }) => {
  const show = await showOnSale({
    free: true,
    name: 'Blue Rooms',
    type: 'art-and-photography',
    startsAt: '2030-01-02T05:30:00.000Z',
    endsAt: '2030-02-17T13:30:00.000Z',
    visit: { openingHours: 'Every day, 11:00 am to 7:00 pm.' },
  });
  await page.goto(show.path);
  await expect(page.getByText('Every day, 11:00 am to 7:00 pm.').first()).toBeVisible();
  await expect(page.getByText('One ticket, any one day you like.')).toBeVisible();

  await signInFromHere(page);
  await getOneOfTheFloor(page);
  await expect(page.getByText('Good for one visit, any day until Sun 17 Feb.')).toBeVisible();
  await expect(page.getByText('Every day, 11:00 am to 7:00 pm.')).toBeVisible();
  await fitsNarrowPhone(page);
});

test('an organizer is asked what each type needs, and can put it right while it sells', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows/new');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('textbox', { name: 'Event name' }).fill('Paper Boats');
  await choose(page, 'What is it?', 'Folk music', 'folk mus');
  await expect(page.getByRole('group', { name: 'Indoors, outdoors or both?' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'How hard is it?' })).toHaveCount(0);
  await choose(page, 'What is it?', 'Art and photography', 'art and photo');
  await chooseDay(page, 'Date', 15, { nextMonth: true });
  await choose(page, 'Start time', '11:00 am');
  await goOn.click();
  await expect(page.getByText('Tell people when it is open.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Opening hours' })).toBeFocused();

  await choose(page, 'What is it?', 'Treks and hikes', 'trek');
  await page
    .getByRole('group', { name: 'How hard is it?' })
    .getByRole('radio', { name: 'Easy' })
    .press('Space');
  await page
    .getByRole('textbox', { name: 'What should people bring?' })
    .fill('water, shoes with grip');
  await expect(
    page
      .getByRole('group', { name: 'Indoors, outdoors or both?' })
      .getByRole('radio', { name: 'Outdoors' }),
  ).toBeChecked();
  await fitsNarrowPhone(page);
  await goOn.click();
  await expect(page.getByRole('heading', { name: 'Where do you meet?' })).toBeVisible();
  await goOn.click();
  await expect(page.getByText('Say where people should meet.')).toBeVisible();
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();
  await expect(page.getByText('water, shoes with grip').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.getByText('It is on sale', { exact: true })).toBeVisible();

  // The check says what still keeps it off the page of its kind, and leads to the answer
  const weather = page.getByRole('button', { name: 'Say what happens then' });
  await weather.press('Enter');
  await page
    .getByRole('group', { name: 'What if the weather is bad?' })
    .getByRole('radio', { name: 'It goes ahead' })
    .check();
  const bring = page.getByRole('textbox', { name: 'What should people bring?' });
  await bring.fill('water, a torch');
  await fitsNarrowPhone(page);
  // Nothing that was typed is lost when it does not get through
  await page.route('**/visit*', (route) => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('We could not tell');
  await expect(bring).toHaveValue('water, a torch');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText(
    'Saved: what visitors of Paper Boats have to know',
  );
  await expect(weather).toHaveCount(0);

  const buyer = await (await browser.newContext()).newPage();
  await buyer.goto(`/${show.slug}`);
  await buyer
    .getByRole('link', { name: /Paper Boats/ })
    .first()
    .click();
  await expect(buyer.getByRole('region', { name: 'Good to know' })).toContainText(
    'Goes ahead in rain. Dress for it.',
  );
  await expect(buyer.getByRole('region', { name: 'Good to know' })).toContainText('water, a torch');
});

const festival = (name: string, startsAt: string, endsAt?: string) => ({ name, startsAt, endsAt });
/** Four of them, one over the end of a month. */
const fourFestivals = (city: string) =>
  showOnSale({
    free: true,
    type: 'music-festivals',
    city,
    ...festival('First Light', '2030-01-12T10:00:00.000Z'),
    also: [
      festival('Over the Month', '2030-01-30T10:00:00.000Z', '2030-02-02T16:00:00.000Z'),
      festival('Second Light', '2030-02-09T10:00:00.000Z'),
      festival('Third Light', '2030-02-10T10:00:00.000Z'),
    ],
  });

test('too few festivals for months stand by day, as in every other category', async ({ page }) => {
  const city = own('Fair');
  await fourFestivals(city);
  await page.goto(explore('/festivals', { city }));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Festivals in ${city}, any day`);
  await expect(results(page).getByRole('link', { name: /First Light/ })).toBeVisible();
  await expect(theirDays(page).filter({ hasText: /^January/ })).toHaveCount(0);
});

test('festivals stand by month from six on, with a strip for each month they are in', async ({
  page,
}) => {
  const city = own('Fair');
  await fourFestivals(city);
  await showOnSale({
    free: true,
    type: 'food-festivals',
    city,
    ...festival('Spice Lawn', '2030-02-16T10:00:00.000Z'),
    also: [festival('Mango Lawn', '2030-04-13T10:00:00.000Z')],
  });
  await page.goto(explore('/festivals', { city }));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Festivals in ${city}, any month`,
  );
  await expect(theirDays(page)).toHaveText([/^January/, /^February/, /^April/]);
  // January has 31 days, and February 2030 has 28
  const strips = (name: string) =>
    results(page)
      .locator('.explore-festival')
      .filter({ hasText: name })
      .locator('svg:is([viewBox="0 0 244 24"], [viewBox="0 0 220 24"])');
  await expect(strips('First Light')).toHaveCount(1);
  await expect(strips('Over the Month')).toHaveCount(2);
  await fitsNarrowPhone(page);

  // With the keyboard
  const month = titleWord(page, 'any month');
  await canAnswer(month);
  await month.press('Enter');
  await expect((await popupOpened(page)).getByRole('option')).toHaveText([
    /^Any month/,
    /^January.*2 festivals/,
    /^February.*4 festivals/,
    /^April.*1 festival/,
  ]);
  // It opens at what is chosen, "Any month"
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    new RegExp(`^Festivals in ${city}, in February`),
  );
  await expect(theirDays(page)).toHaveText([/^February/]);
  await page.reload();
  await expect(results(page).getByRole('link')).toHaveText([
    /Over the Month/,
    /Second Light/,
    /Third Light/,
    /Spice Lawn/,
  ]);
});

test('children and places are filters where they divide a list, each taken off with a press', async ({
  page,
}) => {
  const city = own('Town');
  await showOnSale({
    free: true,
    name: 'Any Evening',
    type: 'folk-music',
    city,
    also: Array.from({ length: 9 }, (_, nth) => ({ name: `Song ${nth}` })),
  });
  await showOnSale({ free: true, name: 'Puppet Hour', type: 'childrens-theatre', city });
  await showOnSale({
    free: true,
    name: 'Open Air Plays',
    type: 'plays',
    city,
    visit: { setting: 'outdoors', forChildren: true },
  });
  await page.goto(explore('', { city }));
  const filters = page.getByRole('button', { name: /^Filters/ });
  await canAnswer(filters);
  await filters.press('Enter');
  const popup = await popupOpened(page);
  const [children, place] = [
    popup.getByRole('group', { name: 'Children' }),
    popup.getByRole('group', { name: 'Place' }),
  ];
  await children.getByRole('radio', { name: 'For anybody' }).press('ArrowRight');
  await expect(children.getByRole('radio', { name: 'For children' })).toBeChecked();
  // "Any place", "Indoors", "Outdoors"
  await place.getByRole('radio', { name: 'Any place' }).press('ArrowRight');
  await expect(place.getByRole('radio', { name: 'Indoors' })).toBeChecked();
  await place.getByRole('radio', { name: 'Indoors' }).press('ArrowRight');
  await expect(place.getByRole('radio', { name: 'Outdoors' })).toBeChecked();
  await fitsNarrowPhone(page);
  await page.getByRole('button', { name: 'Show 1 event' }).press('Space');
  await expect(filters).toHaveAccessibleName('Filters, 2 set');
  await expect(results(page).getByRole('link')).toHaveText([/Open Air Plays/]);
  await expect(page).toHaveURL(/children=yes/);
  await expect(page).toHaveURL(/setting=outdoors/);
  await page.getByRole('button', { name: 'Remove Outdoors' }).click();
  await expect(page.getByText('2 events, soonest first')).toBeVisible();

  await page.goto(explore('', { city, children: 'yes', setting: 'outdoors' }));
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByText('12 events, soonest first')).toBeVisible();
  await expect(page).not.toHaveURL(/children|setting/);
});

test('a filter that is taken off before the page can answer goes as soon as it can', async ({
  page,
}) => {
  const city = own('Town');
  await showOnSale({ free: true, name: 'Puppet Hour', type: 'childrens-theatre', city });
  await showOnSale({
    free: true,
    name: 'Open Air Plays',
    type: 'plays',
    city,
    visit: { setting: 'outdoors', forChildren: true },
  });
  for (const button of ['Remove Outdoors', 'Clear all']) {
    const release = await holdBackCode(page);
    await page.goto(explore('', { city, children: 'yes', setting: 'outdoors' }), {
      waitUntil: 'commit',
    });
    await page.getByRole('button', { name: button }).click();
    release();
    await expect(page).not.toHaveURL(/setting/);
    await expect(
      results(page)
        .getByRole('link', { name: /Puppet Hour/ })
        .first(),
    ).toBeVisible();
  }
});

test('what a person at Kataar picks has a shelf of its own and a list, and a page says how that works', async ({
  page,
}) => {
  const city = own('Town');
  const shows = await Promise.all(
    Array.from({ length: 4 }, (_, nth) =>
      showOnSale({
        free: true,
        name: `Chosen ${nth}`,
        city,
        startsAt: `2030-01-1${nth}T14:30:00.000Z`,
        also: [{ name: `Another ${nth}` }],
      }),
    ),
  );
  await Promise.all(shows.map(({ eventId }) => kataarDecides('pick', eventId)));
  await page.goto(explore('', { city }));
  const shelf = page.getByRole('region', { name: 'Picked by Kataar' });
  await expect(shelf.getByRole('link', { name: /Chosen/ })).toHaveText([
    /Chosen 0/,
    /Chosen 1/,
    /Chosen 2/,
    /Chosen 3/,
  ]);
  await expect(shelf).toContainText('Chosen by a person. Nobody paid for it.');
  await fitsNarrowPhone(page);
  await shelf.getByRole('link', { name: 'See the list' }).click();
  await expect(page.getByRole('button', { name: 'Remove Picked by Kataar' })).toBeVisible();
  await expect(page.getByText('4 events, soonest first')).toBeVisible();

  await page.goto('/explore/how');
  await expect(page.getByRole('heading', { name: 'Picked by Kataar' })).toBeVisible();
  await fitsNarrowPhone(page);
});
