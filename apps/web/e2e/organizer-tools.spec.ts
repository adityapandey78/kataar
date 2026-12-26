import { expect, test, type Browser } from '@playwright/test';
import type {
  EventAvailability,
  EventDetails,
  EventSetup,
  Json,
  OrderList,
  TillView,
} from '@kataar/shared';
import {
  buySeat,
  chooseDay,
  fakeRazorpay,
  readLatestMail,
  openDashboard,
  openSeats,
  pressHoldForSeat,
  changeAnswer,
  type Show,
  createShowOnSale,
  signInFromHere,
  waitUntilStill,
  takeSeats,
  uniqueEmail,
  loseAnswerOnce,
  refuseOnce,
} from '@e2e/support';

/** Half past seven in the evening on the tenth, the month after next: near enough for our calendar, and with free days after it. */
const tenthOfAMonth = (): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 10, 14)).toISOString();
};

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const buyerOf = async (show: Show, browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  await fakeRazorpay(page);
  await page.goto(show.path);
  const email = await signInFromHere(page);
  await buySeat(page, 'A', 1);
  return { page, email };
};

test('an event is moved to another day, its buyer reads of it, and gives the ticket back with one press', async ({
  page,
  browser,
}) => {
  const show = await createShowOnSale({ startsAt: tenthOfAMonth() });
  const buyer = await buyerOf(show, browser);

  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: `Change the date of ${show.name}` }).click();
  const save = page.getByRole('button', { name: 'Save' });
  await save.click();
  await expect(page.getByText('It starts then already.', { exact: false })).toBeVisible();
  await chooseDay(page, 'Date', 17);
  await save.click();
  const question = page.getByRole('alertdialog', { name: `Move ${show.name}?` });
  await expect(question).toContainText('We write to 1 buyer with tickets at once');
  await question.getByRole('button', { name: 'Move it' }).click();
  await expect(page.locator('.toast')).toContainText(`Moved: ${show.name}`);
  await expect(question).toBeHidden();
  await expect(page.getByRole('button', { name: `Change the date of ${show.name}` })).toBeFocused();

  const mail = await readLatestMail(buyer.email, 'has a new date');
  expect(mail).toMatch(/It was: .*\b10\b.*\s+It is now: .*\b17\b/);
  expect(mail).toContain('all of your');

  await buyer.page.goto('/tickets');
  await expect(buyer.page.getByText('This event was moved')).toBeVisible();
  await expect(
    buyer.page.getByText(/It was on \w+ 10 \w+, 7:30 pm\. It is now on \w+ 17 \w+, 7:30 pm/),
  ).toBeVisible();
  await buyer.page.getByRole('button', { name: `Give back 1 ticket for ${show.name}` }).click();
  await buyer.page
    .getByRole('alertdialog', { name: 'Give back 1 ticket?' })
    .getByRole('button', { name: 'Give back' })
    .click();
  await expect(buyer.page.locator('.toast')).toContainText(`Given back: 1 ticket for ${show.name}`);
  await expect(buyer.page.getByRole('heading', { name: 'Money coming back' })).toBeVisible();
  await expect(
    buyer.page.getByText('You gave these tickets back, because the event was moved.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(buyer.page.getByText('This event was moved')).toHaveCount(0);
});

test('a copy of an event asks for its day alone, and sells like the first', async ({ page }) => {
  const show = await createShowOnSale({ startsAt: tenthOfAMonth(), type: 'stand-up' });
  const first = (await (
    await show.organizer.get(`/v1/events/${show.eventId}`)
  ).json()) as Json<EventSetup>;

  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('link', { name: 'Make a copy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: `Copy ${show.name}` })).toBeVisible();
  await expect(
    page.getByText('Everything is filled in as before, but the day.', { exact: false }),
  ).toBeVisible();
  const goOn = page.getByRole('button', { name: 'Continue' });
  await goOn.click();
  await expect(page.getByText('Choose a date.')).toBeVisible();
  await chooseDay(page, 'Date', 20, { nextMonth: true });
  await goOn.click();
  await expect(page.getByRole('heading', { name: 'Where is it?' })).toBeVisible();
  await goOn.click();
  await expect(page.getByRole('heading', { name: 'What does it cost?' })).toBeVisible();
  await goOn.click();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.locator('.toast')).toContainText(`On sale: ${show.name}`);
  // The message is there before its page is
  await page.waitForURL(/\/shows\/[\da-f-]{36}$/);

  const id = page.url().split('/').at(-1)!;
  expect(id).not.toBe(show.eventId);
  const copy = (await (await show.organizer.get(`/v1/events/${id}`)).json()) as Json<EventSetup>;
  const alike = ({
    name,
    type,
    venueId,
    maxTicketsPerHold,
    holdTtlSeconds,
    waitingRoom,
    onExplore,
    ticketTypes,
  }: Json<EventSetup>) => ({
    name,
    type,
    venueId,
    maxTicketsPerHold,
    holdTtlSeconds,
    waitingRoom,
    onExplore,
    prices: ticketTypes.map(({ id: _id, ...price }) => price),
  });
  expect(alike(copy)).toEqual(alike(first));
  expect(copy).toMatchObject({ status: 'on_sale', seriesId: null });
  expect(copy.startsAt.slice(8)).toBe('20T14:00:00.000Z');
});

test('a draft is deleted from its page after a question, and Undo makes it again', async ({
  page,
}) => {
  const show = await createShowOnSale();
  const { id: _id, ...first } = (await (
    await show.organizer.get(`/v1/events/${show.eventId}`)
  ).json()) as Json<EventSetup>;
  const made = await show.organizer.post('/v1/events', {
    data: {
      venueId: first.venueId,
      name: 'A First Try',
      startsAt: first.startsAt,
      ticketTypes: first.ticketTypes.map(({ id: _type, ...type }) => type),
    },
  });
  const draft = (await made.json()) as { id: string };

  await openDashboard(page, show, `/shows/${draft.id}`);
  await page.getByRole('button', { name: 'Delete A First Try' }).click();
  const question = page.getByRole('alertdialog', { name: 'Delete A First Try?' });
  await question.getByRole('button', { name: 'Keep it' }).click();
  await expect(question).toBeHidden();
  await page.getByRole('button', { name: 'Delete A First Try' }).click();
  await question.getByRole('button', { name: 'Delete' }).click();
  await page.waitForURL('/dashboard/shows?when=draft');
  await expect(page.getByText('No drafts')).toBeVisible();
  const slip = page.locator('.toast');
  await expect(slip).toContainText('Deleted: A First Try');
  await waitUntilStill(slip);
  await slip.getByRole('button', { name: 'Undo' }).click();
  await expect(slip).toContainText('It is back: A First Try');
  await waitUntilStill(slip);
  await slip.getByRole('link', { name: 'Open it' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'A First Try' })).toBeVisible();
  await expect(page.getByText('Not on sale yet')).toBeVisible();

  await page.goto(`/dashboard/shows/${show.eventId}`);
  await expect(page.getByRole('link', { name: 'Make a copy' })).toBeVisible();
  await expect(page.getByRole('button', { name: `Delete ${show.name}` })).toHaveCount(0);
});

const CLUB = {
  sections: [{ name: 'Floor', kind: 'general_admission', capacity: 100, priceMinor: 50_000 }],
};

test('Undo brings back all that was said about a draft', async ({ page }) => {
  const show = await createShowOnSale({ venue: CLUB });
  const read = async (id: string) =>
    (await (await show.organizer.get(`/v1/events/${id}`)).json()) as Json<EventSetup>;
  const { venueId, ticketTypes } = await read(show.eventId);
  const startsAt = tenthOfAMonth();
  const at = (hours: number) => new Date(Date.parse(startsAt) + hours * 3_600_000).toISOString();
  const [floor] = ticketTypes[0]!.sectionIds;
  const made = await show.organizer.post('/v1/events', {
    data: {
      venueId,
      name: 'Night Walk',
      type: 'treks',
      description: 'Up in the dark.',
      minAge: 16,
      languages: ['hi', 'en'],
      terms: 'No re-entry.',
      startsAt,
      endsAt: at(5),
      endIsGuess: true,
      doorsAt: at(-1),
      salesOpenAt: at(-240),
      salesEndAt: at(-6),
      holdTtlSeconds: 300,
      maxTicketsPerHold: 4,
      maxTicketsPerPerson: 6,
      waitingRoom: true,
      onExplore: true,
      sectionLimits: [{ sectionId: floor, places: 60 }],
      level: 'fitness',
      included: ['guide'],
      notIncluded: ['The bus'],
      bring: ['2 litres of water'],
      weather: 'may_move',
      openingHours: '6 am to 6 pm',
      setting: 'outdoors',
      forChildren: true,
      performers: [{ name: 'Meera Joshi', role: 'Guide' }, { name: 'Arjun Rao' }],
      sponsors: [{ name: 'A Tea House', link: 'https://example.com/tea' }],
      ticketTypes: [
        {
          name: 'Walker',
          priceMinor: 75_000,
          currency: 'INR',
          sectionIds: [floor],
          batches: [
            { name: 'Early bird', priceMinor: 50_000, quantity: 20, endsAt: at(-100) },
            { name: 'Second', priceMinor: 60_000, opensAt: at(-90), quantity: 30 },
            { name: 'Regular', priceMinor: 75_000 },
          ],
        },
      ],
    },
  });
  expect(made.status(), await made.text()).toBe(201);
  const { id } = (await made.json()) as { id: string };
  const first = await read(id);
  // Whoever adds a field to an event says it here too, or this test proves less than it says
  const unsaid = Object.entries(first).flatMap(([key, value]) =>
    value === null || value === false || (Array.isArray(value) && value.length === 0) ? [key] : [],
  );
  expect(unsaid.toSorted()).toEqual([
    'allAges',
    'cancelledAt',
    'isPass',
    'poster',
    'publishedAt',
    'seriesId',
    'stoppedBecause',
    'suggestedType',
    'video',
  ]);

  await openDashboard(page, show, `/shows/${id}`);
  await page.getByRole('button', { name: 'Delete Night Walk' }).click();
  await page
    .getByRole('alertdialog', { name: 'Delete Night Walk?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await page.waitForURL('/dashboard/shows?when=draft');
  const slip = page.locator('.toast');
  await expect(slip).toContainText('Deleted: Night Walk');
  await waitUntilStill(slip);
  await slip.getByRole('button', { name: 'Undo' }).click();
  await expect(slip).toContainText('It is back: Night Walk');
  await waitUntilStill(slip);
  await slip.getByRole('link', { name: 'Open it' }).click();
  await page.waitForURL(/\/shows\/[\da-f-]{36}$/);
  const again = await read(page.url().split('/').at(-1)!);
  expect(again.id).not.toBe(id);
  const nameless = <T extends { id: string }>(all: T[]) => all.map(({ id: _id, ...rest }) => rest);
  const said = ({
    id: _id,
    version: _version,
    createdAt: _createdAt,
    performers,
    sponsors,
    ticketTypes: prices,
    ...rest
  }: Json<EventSetup>) => ({
    ...rest,
    performers: nameless(performers),
    sponsors: nameless(sponsors),
    prices: nameless(prices),
  });
  expect(said(again)).toEqual(said(first));
});

test('at the door nothing is held twice, however its answer gets lost', async ({ page }) => {
  const HOLDS = '**/v1/events/*/holds';
  const show = await createShowOnSale({ venue: CLUB, startsAt: tenthOfAMonth() });
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  const keys: (string | undefined)[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/holds')) {
      keys.push(request.headers()['idempotency-key']);
    }
  });
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  const uncertain = page
    .getByText('We could not tell whether they are held', { exact: false })
    .first();
  await loseAnswerOnce(page, HOLDS, 504);
  await hold.click();
  await expect(uncertain).toBeVisible();

  await refuseOnce(page, HOLDS, 409, {
    code: 'idempotency.in_progress',
    message: 'The first request is still running',
  });
  await hold.click();
  await expect.poll(() => keys.length).toBe(2);
  await expect(uncertain).toBeVisible();
  await hold.click();
  await expect(page.getByRole('form', { name: 'Take the payment' })).toBeVisible();
  expect(new Set(keys).size).toBe(1);
});

test('at the door a seat whose answer got lost stays picked, and is asked for again', async ({
  page,
}) => {
  const show = await createShowOnSale({ startsAt: tenthOfAMonth() });
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await loseAnswerOnce(page, '**/v1/events/*/holds');
  await pressHoldForSeat(page, 'A', 3);
  await expect(page.getByText('Only 19 left')).toBeVisible();
  await expect(page.getByText(/has been taken/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await expect(page.getByRole('form', { name: 'Take the payment' })).toBeVisible();
});

test('a sale whose answer is lost is asked for again, never sold twice, and paid as it was the first time', async ({
  page,
}) => {
  const show = await createShowOnSale({ venue: CLUB, startsAt: tenthOfAMonth() });
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  const till = async () =>
    ((await (await show.organizer.get('/v1/reports/till')).json()) as Json<TillView>).ways;
  const [hold, ask] = [
    page.getByRole('button', { name: 'Hold 1 ticket' }),
    page.getByRole('button', { name: 'Ask again' }),
  ];
  const slip = page.locator('.toast');

  const sellWithLostAnswer = async (arrives: boolean) => {
    await page.route(
      '**/v1/holds/*/confirm',
      async (route) => {
        if (arrives) {
          await route.fetch();
        }
        await route.abort();
      },
      { times: 1 },
    );
    await hold.click();
    await page.getByText('UPI', { exact: true }).click();
    await page.getByLabel('Name, if they like').fill('Asha Rao');
    await page.getByRole('button', { name: 'Sell 1 ticket' }).click();
    await expect(
      page.getByText('It may be sold already. Press Ask again', { exact: false }).first(),
    ).toBeVisible();
    await expect(ask).toBeFocused();
    // Nothing that would make page and till say different things, or sell the places a second time
    for (const name of ['Cash', 'UPI', 'Card', 'Free']) {
      await expect(page.getByRole('radio', { name })).toBeDisabled();
    }
    await expect(page.getByLabel('Name, if they like')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Let them go' })).toHaveCount(0);
  };

  await sellWithLostAnswer(true);
  expect(await till()).toMatchObject([{ paidBy: 'upi', orders: 1 }]);
  await page.keyboard.press('Enter');
  await expect(slip).toContainText('Sold: 1 ticket, ₹500, UPI');
  expect(await till()).toMatchObject([{ paidBy: 'upi', orders: 1, tickets: 1 }]);

  await sellWithLostAnswer(false);
  expect(await till()).toMatchObject([{ paidBy: 'upi', orders: 1 }]);
  await ask.click();
  await expect(hold).toBeVisible();
  expect(await till()).toMatchObject([{ paidBy: 'upi', orders: 2, tickets: 2 }]);
  await expect(page.getByRole('button', { name: /^Print the tickets/ })).toHaveCount(2);

  await sellWithLostAnswer(false);
  await page.route(
    '**/v1/holds/*/confirm',
    (route) =>
      route.fulfill({
        status: 409,
        json: {
          statusCode: 409,
          code: 'hold.expired',
          message: 'Time ran out, and these tickets went back on sale.',
        },
      }),
    { times: 1 },
  );
  await ask.click();
  await expect(
    page
      .getByText('If you have the money already, do not take it twice.', { exact: false })
      .first(),
  ).toBeVisible();
  await expect(hold).toBeVisible();
  expect(await till()).toMatchObject([{ paidBy: 'upi', orders: 2 }]);
});

test('at the door the batch that counts sells before it opens too, and page, ticket, till and a question asked again say the same price', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', 'yes');
  });
  const batches = [
    { name: 'Early bird', priceMinor: 30_000, quantity: 2 },
    { name: 'Regular', priceMinor: 50_000, opensAt: inHours(20) },
  ];
  const show = await createShowOnSale({
    venue: {
      sections: [{ name: 'Stalls', kind: 'general_admission', capacity: 100, priceMinor: 50_000 }],
    },
    startsAt: tenthOfAMonth(),
    batches,
  });
  const { ticketTypes } = (await (
    await show.organizer.get(`/v1/events/${show.eventId}`)
  ).json()) as Json<EventSetup>;
  const elsewhere = async () =>
    expect(
      (
        await show.organizer.post(`/v1/events/${show.eventId}/holds`, {
          data: { generalAdmission: [{ sectionId: ticketTypes[0]!.sectionIds[0], quantity: 1 }] },
        })
      ).status(),
    ).toBe(201);
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  const [hold, total] = [
    page.getByRole('button', { name: 'Hold 1 ticket' }),
    page.locator('.sticky').getByText(/^₹/),
  ];
  await expect(page.getByText('Early bird').first()).toBeVisible();
  await expect(total).toHaveText('₹300');

  // The answer is lost, and somebody else gets the other one meanwhile. Asked again, it is still the ticket that was held for the lower price
  await loseAnswerOnce(page, '**/v1/events/*/holds');
  await hold.click();
  await expect(
    page.getByText('We could not tell whether they are held', { exact: false }).first(),
  ).toBeVisible();
  await elsewhere();
  await expect(total).toHaveText('₹500');
  await expect(page.getByText('Regular').first()).toBeVisible();
  await hold.click();
  const payment = page.getByRole('form', { name: 'Take the payment' });
  await expect(payment.getByText('₹300')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Sold: 1 ticket, ₹300, cash');
  await page.getByRole('button', { name: /^Print the tickets/ }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
  await expect(page.locator('.paper-ticket')).toContainText('₹300');
  const till = async () =>
    ((await (await show.organizer.get('/v1/reports/till')).json()) as Json<TillView>).ways;
  expect(await till()).toMatchObject([{ paidBy: 'cash', tickets: 1, soldMinor: 30_000 }]);

  await hold.click();
  await expect(payment.getByText('₹500')).toBeVisible();
  await page.getByRole('button', { name: 'Sell 1 ticket' }).click();
  await expect(page.locator('.toast')).toContainText('Sold: 1 ticket, ₹500, cash');
  expect(await till()).toMatchObject([{ paidBy: 'cash', tickets: 2, soldMinor: 80_000 }]);
});

test('whoever sells at the door is told before a ticket costs more than they have said', async ({
  page,
}) => {
  const batches = [
    { name: 'Early bird', priceMinor: 150_000, quantity: 3 },
    { name: 'Regular', priceMinor: 250_000 },
  ];
  const show = await createShowOnSale({ startsAt: tenthOfAMonth(), batches });
  // The page hears once that every seat is free, and nothing after that
  const allFree = JSON.stringify({
    seats: Buffer.alloc(64, 0xff).toString('base64'),
    places: {},
    fullBatches: [],
  });
  await page.route('**/live', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      headers: { 'access-control-allow-origin': '*' },
      body: `event: snapshot\ndata: ${allFree}\n\n`,
    }),
  );
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row B, seat 10\b/ }).click();
  await takeSeats(show, 0, 3);
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  await hold.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Early bird has just sold out' }),
  ).toContainText('1 ticket is ₹2,500 now, not ₹1,500. Nothing is held yet.');
  await expect(hold).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('form', { name: 'Take the payment' }).getByText('₹2,500'),
  ).toBeVisible();
});

test('twenty tickets are sold at the door, one after another, with the keyboard alone', async ({
  page,
}) => {
  const show = await createShowOnSale({ venue: CLUB, startsAt: tenthOfAMonth() });
  await openDashboard(page, show, `/shows/${show.eventId}/box-office`);
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  await expect(hold).toBeFocused();
  for (let sold = 0; sold < 20; sold += 1) {
    await expect(hold).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('radio', { name: 'Cash' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Take the payment' })).toBeHidden();
  }
  await expect(page.locator('.toast')).toContainText('Sold: 1 ticket');
  const availability = async () =>
    (
      (await (
        await show.organizer.get(`/v1/events/${show.eventId}/availability`)
      ).json()) as Json<EventAvailability>
    ).sections.map(({ available }) => available);
  expect(await availability()).toEqual([80]);
  const till = async () =>
    ((await (await show.organizer.get('/v1/reports/till')).json()) as Json<TillView>).ways;
  expect(await till()).toMatchObject([{ paidBy: 'cash', orders: 20, tickets: 20 }]);

  // Four for one who pays by UPI: a number, and an arrow
  await expect(hold).toBeFocused();
  await page.keyboard.press('4');
  await expect(page.getByRole('button', { name: 'Hold 4 tickets' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Cash' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'UPI' })).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Sold: 4 tickets');
  const taken = [
    { paidBy: 'cash', tickets: 20 },
    { paidBy: 'upi', orders: 1, tickets: 4 },
  ];
  expect(await till()).toMatchObject(taken);

  // Somebody leans on the key: the ticket is held, and not sold before the money is there
  await expect(hold).toBeFocused();
  await page.keyboard.down('Enter');
  await expect(page.getByRole('radio', { name: 'UPI' })).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.getByRole('button', { name: 'Let them go' }).press('Enter');
  await expect(page.locator('.toast')).toContainText('1 ticket let go');
  expect(await till()).toMatchObject(taken);
});

// The mails of a sale go through Kafka, which these tests do without: `worker.test.ts` reads them
test('a seat is sold at the box office, printed without a code, and taken back, and the till is right', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', 'yes');
  });
  const show = await createShowOnSale({ startsAt: tenthOfAMonth() });
  const email = uniqueEmail('door');
  // As it is for buyers once it has begun. At the door it sells on
  await changeAnswer<EventDetails>(
    page,
    new RegExp(`/v1/store/${show.slug}/events/${show.eventId}$`),
    (event) => ({ ...event, status: 'closed' }),
  );
  await openDashboard(page, show, '/shows/box-office');
  await expect(page.getByText('Nothing was sold at the box office on this day.')).toBeVisible();
  await page.getByRole('link', { name: `Sell tickets for ${show.name}` }).click();
  await pressHoldForSeat(page, 'A', 1);
  await expect(page.getByRole('heading', { name: 'Take the payment' })).toBeVisible();
  await expect(page.getByText('1 ticket: Stalls A1')).toBeVisible();
  await page.getByLabel('Name, if they like').fill('Asha Rao');
  await page.getByLabel('Email, if they like').fill(email);
  await page.getByRole('button', { name: 'Sell 1 ticket' }).click();
  const slip = page.locator('.toast');
  await expect(slip).toContainText('Sold: 1 ticket');
  await expect(
    page.getByText(`The ticket goes to ${email}.`, { exact: false }).first(),
  ).toBeAttached();
  const [sold] = (
    (await (
      await show.organizer.get(`/v1/orders?eventId=${show.eventId}`)
    ).json()) as Json<OrderList>
  ).orders;
  expect(sold).toMatchObject({ buyer: { name: 'Asha Rao', email }, tickets: 1 });
  const { reference } = sold!;

  await page.getByRole('button', { name: `Print the tickets of order ${reference}` }).click();
  await expect(page.locator('body[data-printed]')).toBeAttached();
  const paper = page.locator('.paper-ticket');
  await expect(paper).toHaveCount(1);
  await expect(paper).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(paper).toBeVisible();
  for (const words of [show.name, reference, 'Row A, seat 1']) {
    await expect(paper).toContainText(words);
  }
  await expect(page.locator('#main')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  await page.getByRole('button', { name: `Cancel order ${reference}` }).click();
  const question = page.getByRole('alertdialog', { name: `Cancel order ${reference}?` });
  await expect(question).toContainText('back yourself. Kataar never had it.');
  await question.getByRole('button', { name: 'Cancel the order' }).click();
  await expect(slip).toContainText(`Cancelled: order ${reference}`);
  await page.getByRole('link', { name: 'Box office' }).click();
  await expect(page.getByText('1 ticket sold', { exact: false })).toContainText('given back');
});
