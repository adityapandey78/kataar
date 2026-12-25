import { expect, type Page, test } from '@playwright/test';
import type { Json, ShowDates } from '@kataar/shared';
import { API_URL } from '@e2e/addresses';
import {
  choose,
  chooseDay,
  holdBack,
  openDashboard,
  openEventSignedIn,
  openSeats,
  type Show,
  showOnSale,
  signInFromHere,
  signInWithCode,
} from '@e2e/support';
import { floorOnly } from '@e2e/venues';

/** Tuesdays at 8 pm in India. */
const TUESDAYS = [
  '2030-01-15T14:30:00.000Z',
  '2030-01-22T14:30:00.000Z',
  '2030-01-29T14:30:00.000Z',
];
const [, SECOND, THIRD] = TUESDAYS;

const weekly = (more: Parameters<typeof showOnSale>[0] = {}) =>
  showOnSale({
    free: true,
    name: 'Fort Trek',
    category: 'outdoors',
    type: 'treks',
    startsAt: TUESDAYS[0],
    moreDates: TUESDAYS.slice(1),
    ...more,
  });
const datesOf = async ({ organizer, eventId }: Show) =>
  ((await (await organizer.get(`/v1/events/${eventId}/dates`)).json()) as Json<ShowDates>).shows;
const dateTicket = (page: Page, day: string) =>
  page
    .getByRole('group', { name: 'Choose your Tuesday' })
    .getByRole('radio', { name: new RegExp(`^Tue ${day} Jan`) });
const floorOf = async ({ organizer, eventId }: Show) => {
  const { sections } = (await (await organizer.get(`/v1/events/${eventId}/sales`)).json()) as {
    sections: { id: string; name: string }[];
  };
  return sections.find(({ name }) => name === 'Floor')!.id;
};
/** One more place on the floor. */
const onFloor = (page: Page) =>
  page.getByRole('group', { name: 'Tickets for Floor' }).getByRole('button', { name: 'One more' });
/** The organizer keeps places of the floor for themselves. */
const keep = async (show: Show, eventId: string, quantity: number) => {
  const sectionId = await floorOf(show);
  for (let left = quantity; left > 0; left -= 10) {
    const hold = await show.organizer.post(`/v1/events/${eventId}/holds`, {
      data: { seatIds: [], generalAdmission: [{ sectionId, quantity: Math.min(left, 10) }] },
    });
    expect(hold.ok(), await hold.text()).toBe(true);
  }
};

test('a weekly event is one card, and its page sells the date that somebody chooses', async ({
  page,
}) => {
  const show = await weekly({ city: 'Lonavala' });
  await page.goto(`/explore?q=${encodeURIComponent('fort trek lonavala')}`);
  const card = page
    .getByRole('link', { name: /Fort Trek/ })
    .filter({ hasText: 'and 2 more dates' });
  await expect(card.first()).toBeVisible();

  await page.goto(`/${show.slug}`);
  await expect(page.getByText('and 2 more dates').first()).toBeVisible();
  await page.goto(show.path);
  await expect(dateTicket(page, '15')).toBeChecked();
  await expect(page.getByText('Tue 15 Jan 2030')).toBeVisible();

  await onFloor(page).click();
  await onFloor(page).click();
  await dateTicket(page, '22').check({ force: true });
  const [, second] = await datesOf(show);
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await page.waitForURL(`/${show.slug}/events/${second!.id}`);
  // What was picked goes along, to the other date and through signing in
  await page.getByRole('button', { name: /^Hold 2 tickets/ }).click();
  await page.waitForURL(/\/sign-in\?/);
  await signInWithCode(page);
  await page.waitForURL(({ pathname }) => pathname === `/${show.slug}/events/${second!.id}`);
  await page.getByRole('button', { name: /^Hold 2 tickets/ }).click();
  await page.waitForURL('**/checkout/**');
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  const sold = (await datesOf(show)).map(({ startsAt, sold: tickets }) => [startsAt, tickets]);
  expect(sold).toEqual([
    [TUESDAYS[0], 0],
    [SECOND, 2],
    [THIRD, 0],
  ]);
});

test('the arrow keys go from date to date, and the keyboard stays where it is', async ({
  page,
}) => {
  const show = await weekly();
  await page.goto(show.path);
  await dateTicket(page, '15').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(dateTicket(page, '22')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Tue 29 Jan 2030')).toBeVisible();
  await expect(dateTicket(page, '29')).toBeFocused();
});

test('says when another date has fewer places than were picked', async ({ page }) => {
  const show = await weekly();
  const [, second] = await datesOf(show);
  await keep(show, second!.id, 99);
  await page.goto(show.path);
  await signInFromHere(page);
  for (let i = 0; i < 3; i++) {
    await onFloor(page).click();
  }
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan has fewer places left')).toBeVisible();
  await expect(
    page.getByText('1 of your 3 places is still picked. Choose others, or another date.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hold 1 ticket/ })).toBeVisible();
});

test('a date that does not load leaves the page as it was, and can be pressed again', async ({
  page,
}) => {
  const show = await weekly();
  const [, second] = await datesOf(show);
  const address = `${API_URL}/v1/store/${show.slug}/events/${second!.id}`;
  await page.goto(show.path);
  await page.route(address, (route) => route.abort());
  // Not `check`, which finds the ticket as it was before by the time it looks
  await dateTicket(page, '22').click({ force: true });
  await expect(
    page.getByText('That date did not load. This is still Tue 15 Jan').first(),
  ).toBeVisible();
  await expect(dateTicket(page, '15')).toBeChecked();
  await page.unroute(address);
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
});

test('the date that was pressed last is the one that comes, however long the one before takes', async ({
  page,
}) => {
  const show = await weekly();
  const [, second] = await datesOf(show);
  await page.goto(show.path);
  const release = await holdBack(page, `${API_URL}/v1/store/${show.slug}/events/${second!.id}`);
  const late = page.waitForResponse((answer) => answer.url().endsWith(`/events/${second!.id}`));
  await dateTicket(page, '22').click({ force: true });
  await dateTicket(page, '29').click({ force: true });
  await expect(page.getByText('Tue 29 Jan 2030')).toBeVisible();
  release();
  await late;
  await expect(dateTicket(page, '29')).toBeChecked();
  await expect(page.getByText('Tue 29 Jan 2030')).toBeVisible();
});

test('a seat that was picked goes along to another date, and is held there', async ({ page }) => {
  const show = await weekly();
  const [first, second] = await datesOf(show);
  await openEventSignedIn(page, show);
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row B, seat 3\b/ }).click();
  await page.getByRole('dialog', { name: 'Stalls' }).getByRole('button', { name: 'Done' }).click();
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await page.getByRole('button', { name: /^Hold 1 ticket/ }).click();
  await page.waitForURL('**/checkout/**');
  const held = (await datesOf(show)).filter(({ held: places }) => places === 1).map(({ id }) => id);
  expect(held).toEqual([second!.id]);
  expect(held).not.toContain(first!.id);
});

test('the link of a series leads to the next date with places, and past those that are gone', async ({
  page,
}) => {
  const show = await weekly({ venue: floorOnly });
  const [first, second] = await datesOf(show);
  await keep(show, first!.id, 100);
  await page.goto(`/${show.slug}/series/${show.eventId}`);
  await page.waitForURL(`/${show.slug}/events/${second!.id}`);
  await expect(dateTicket(page, '15')).toHaveAccessibleName(/Sold out/);
});

test('two times on one day are chosen after the date, and a pass stands under the dates', async ({
  page,
}) => {
  const show = await weekly({
    venue: floorOnly,
    floorPlaces: 60,
    startsAt: '2030-01-15T05:30:00.000Z',
    moreDates: ['2030-01-15T14:30:00.000Z', '2030-01-22T05:30:00.000Z'],
  });
  const setup = (await (await show.organizer.get(`/v1/events/${show.eventId}`)).json()) as {
    venueId: string;
    ticketTypes: { name: string; currency: string; sectionIds: string[] }[];
  };
  const ticketTypes = setup.ticketTypes.map(({ name, currency, sectionIds }) => ({
    name,
    currency,
    sectionIds,
    priceMinor: 120_000,
  }));
  const pass = (await (
    await show.organizer.post('/v1/events', {
      data: {
        venueId: setup.venueId,
        name: 'All three treks',
        passFor: show.eventId,
        startsAt: '2030-01-15T05:30:00.000Z',
        endsAt: '2030-01-22T09:30:00.000Z',
        ticketTypes,
        sectionLimits: [{ sectionId: await floorOf(show), places: 40 }],
      },
    })
  ).json()) as { id: string };
  expect((await show.organizer.post(`/v1/events/${pass.id}/publish`)).ok()).toBe(true);

  await page.goto(show.path);
  const times = page.getByRole('group', { name: 'Choose a time' });
  await expect(times.getByRole('radio', { name: '11:00 am' })).toBeChecked();
  await times.getByRole('radio', { name: '8:00 pm' }).check({ force: true });
  await expect(page.getByText('Tue 15 Jan 2030')).toBeVisible();
  await expect(times.getByRole('radio', { name: '8:00 pm' })).toBeChecked();
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(times).toHaveCount(0);

  await page.getByRole('link', { name: /All three treks/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'All three treks' })).toBeVisible();
  await expect(page.getByRole('link', { name: /All three treks/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await dateTicket(page, '15').check({ force: true });
  await expect(page.getByRole('heading', { level: 1, name: 'Fort Trek' })).toBeVisible();
});

test('an organizer types a weekly event once, takes a date out, and puts all of them on sale', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows/new');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('textbox', { name: 'Event name' }).fill('Monsoon Trek');
  await choose(page, 'What is it?', 'Trek', 'trek');
  await page.getByRole('radio', { name: 'Several dates, a ticket for each' }).check();
  await goOn.click();
  await expect(page.getByText('Choose the first date.')).toBeVisible();
  await chooseDay(page, 'First date', 1, { nextMonth: true });
  await chooseDay(page, 'Last date', 22);
  await choose(page, 'Start time', '6:00 am');
  const dates = page.getByRole('region', { name: 'The dates' });
  await expect(dates.getByRole('status')).toContainText('4 dates');
  await expect(dates.getByRole('button', { name: /^Take out/ })).toHaveCount(4);

  // One is a holiday. Undo brings it back, and the keyboard stays among the dates
  await dates.getByRole('button', { name: /^Take out \w+ 8 / }).press('Enter');
  await expect(dates.getByRole('status')).toContainText('3 dates');
  await expect(dates.getByRole('button', { name: /^Take out \w+ 15 / })).toBeFocused();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(dates.getByRole('status')).toContainText('4 dates');
  await dates.getByRole('button', { name: /^Take out \w+ 8 / }).click();
  // And one more stands beside the pattern
  await dates.getByRole('button', { name: 'Add one more date' }).click();
  await chooseDay(page, 'Date', 22, { nextMonth: true });
  await expect(page.getByText('That date is there already.')).toBeVisible();
  await chooseDay(page, 'Date', 23);
  await page.getByRole('button', { name: 'Add this date' }).click();
  await expect(dates.getByRole('status')).toContainText('4 dates');
  await goOn.click();

  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  // Each date ends at a time of its own
  await expect(
    page.getByRole('group', { name: 'When do online sales end?' }).getByRole('radio'),
  ).toHaveCount(2);
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await page.getByRole('button', { name: 'Sell fewer places of Floor' }).click();
  await page.getByRole('textbox', { name: 'Places to sell' }).fill('101');
  await goOn.click();
  await expect(page.getByText('Type a number from 1 to 100.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Places to sell' }).fill('40');
  await goOn.click();
  await expect(page.getByText('4 dates with 60 places each.')).toBeVisible();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  const question = page.getByRole('alertdialog', { name: 'Put 4 dates on sale?' });
  await question.getByRole('button', { name: 'Put 4 dates on sale' }).click();
  await expect(page.getByText('It is on sale', { exact: true })).toBeVisible();
  const panel = page.getByRole('region', { name: 'Dates' });
  await expect(panel.getByRole('link', { name: /0 of 60 sold/ })).toHaveCount(4);

  await page.goto('/dashboard/shows');
  await expect(page.getByRole('link', { name: /^Monsoon Trek/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /^Monsoon Trek/ })).toContainText('and 3 more dates');

  const theirs = await browser.newPage();
  await theirs.goto(`/${show.slug}`);
  await theirs
    .getByRole('link', { name: /Monsoon Trek/ })
    .first()
    .click();
  await expect(
    theirs.getByRole('group', { name: 'Choose your date' }).getByRole('radio'),
  ).toHaveCount(4);
  await theirs.close();
});

test('a change is made for one date or for all, and leaving the question changes nothing', async ({
  page,
}) => {
  const show = await weekly();
  const words = async () => {
    const setups = (await datesOf(show)).map(
      async ({ id }) =>
        (
          (await (await show.organizer.get(`/v1/events/${id}`)).json()) as {
            description: string | null;
          }
        ).description,
    );
    return Promise.all(setups);
  };
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const about = page.getByRole('region', { name: 'About' });
  const question = page.getByRole('alertdialog', {
    name: 'Change only Tue 15 Jan, or all 3 coming dates?',
  });
  const say = async (text: string) => {
    await about.getByRole('button', { name: /^(Change|Add)/ }).click();
    await about.getByRole('textbox').fill(text);
    await about.getByRole('button', { name: 'Save' }).click();
    await expect(question).toBeVisible();
  };
  await say('Bring water.');
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(about.getByRole('button', { name: 'Save' })).toBeFocused();
  expect(new Set(await words()).size).toBe(1);
  await about.getByRole('button', { name: 'Save' }).click();
  await question.getByRole('button', { name: 'Only this date' }).click();
  await expect
    .poll(async () => (await words()).map((text) => text === 'Bring water.'))
    .toEqual([true, false, false]);
  await say('Bring two litres of water.');
  await question.getByRole('button', { name: 'All coming dates' }).click();
  await expect
    .poll(async () => (await words()).map((text) => text === 'Bring two litres of water.'))
    .toEqual([true, true, true]);
});

test('whoever saves before the other dates have come is asked all the same', async ({ page }) => {
  const show = await weekly();
  const comes = await holdBack(page, /\/v1\/events\/[^/]+\/dates$/);
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const about = page.getByRole('region', { name: 'About' });
  await about.getByRole('button', { name: /^(Change|Add)/ }).click();
  await about.getByRole('textbox').fill('Bring water.');
  await about.getByRole('button', { name: 'Save' }).click();
  comes();
  await expect(
    page.getByRole('alertdialog', { name: 'Change only Tue 15 Jan, or all 3 coming dates?' }),
  ).toBeVisible();
});

test('an organizer adds dates to an event on sale, and reads why there is no pass for them', async ({
  page,
}) => {
  const show = await weekly({ moreDates: [] });
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const more = page.getByRole('region', { name: 'More dates' });
  await more.getByRole('button', { name: 'Add dates' }).click();
  await chooseDay(page, 'First date', 1, { nextMonth: true });
  await chooseDay(page, 'Last date', 14); // two Tuesdays, whatever day the month begins with
  await more.getByRole('button', { name: 'Save' }).click();
  const panel = page.getByRole('region', { name: 'Dates' });
  await expect(panel.getByText('2 dates are not on sale yet.')).toBeVisible();
  await panel.getByRole('button', { name: 'Put them on sale' }).click();
  await page
    .getByRole('alertdialog', { name: 'Put 2 dates on sale?' })
    .getByRole('button', { name: 'Put 2 dates on sale' })
    .click();
  await expect(panel.getByText('not on sale yet')).toHaveCount(0);
  await expect
    .poll(async () => (await datesOf(show)).map(({ status }) => status))
    .toEqual(['on_sale', 'on_sale', 'on_sale']);

  await panel.getByRole('link', { name: 'Add a season pass' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'No places left for a season pass' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to the dates' }).click();
  await expect(panel).toBeVisible();
});

test('an organizer adds a season pass, with the places that the dates leave over', async ({
  page,
}) => {
  const show = await weekly({ venue: floorOnly, floorPlaces: 60 });
  await openDashboard(page, show, `/shows/new?passFor=${show.eventId}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Season pass for Fort Trek' }),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Event name' })).toHaveValue(
    'Season pass: Fort Trek',
  );
  await expect(page.getByRole('radio', { name: 'Several days, one ticket' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Several dates, a ticket for each' })).toHaveCount(
    0,
  );
  // The dates do not say when they end, so the pass cannot know it
  await choose(page, 'Ends at', '11:00 pm');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await goOn.click();
  await expect(page.getByRole('radio', { name: /Rang Bhavan/ })).toBeChecked();
  await goOn.click();
  await expect(page.getByRole('textbox', { name: 'Places to sell' })).toHaveValue('40');
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();
  await expect(page.getByText('Buyers find it on the page of the dates')).toBeVisible();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.getByText('It is on sale', { exact: true })).toBeVisible();
  const passes = (await datesOf(show)).filter(({ isPass }) => isPass);
  expect(passes).toMatchObject([
    { name: 'Season pass: Fort Trek', status: 'on_sale', capacity: 40, explore: { state: 'off' } },
  ]);
  // It stands on the page of every date
  await page.goto(show.path);
  await expect(page.getByRole('link', { name: /Season pass: Fort Trek/ })).toBeVisible();
});
