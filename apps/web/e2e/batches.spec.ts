import { expect, type Page, test } from '@playwright/test';
import {
  waitUntilInteractive,
  chooseOption,
  chooseDay,
  fakeRazorpay,
  holdSeat,
  setTabHidden,
  openDashboard,
  openSigningIn,
  openEventSignedIn,
  openSeats,
  expectHeading,
  expectHeadingInTime,
  type Show,
  createShowOnSale,
  takeSeats,
  loseAnswerOnce,
  HOLDS,
  pressHoldForSeat,
  signInWithCode,
} from '@e2e/support';

const HOUR_MS = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS).toISOString();
const EARLY = { name: 'Early bird', priceMinor: 150_000 };
const REGULAR = { name: 'Regular', priceMinor: 250_000 };
/** What a buyer reads, booking fee included. */
const [EARLY_IN_FULL, REGULAR_IN_FULL] = ['₹1,553.10', '₹2,588.50'];
const stallsOnly = {
  venue: {
    sections: [
      {
        name: 'Stalls',
        kind: 'reserved',
        priceMinor: REGULAR.priceMinor,
        rows: [{ label: 'A', seats: 10 }],
      },
    ],
  },
};

const fitsOnAPhone = async (page: Page): Promise<void> => {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.setViewportSize(size);
};

test('a buyer sees every price before sales open, and pays that of the open batch', async ({
  page,
}) => {
  await fakeRazorpay(page);
  const show = await createShowOnSale({
    batches: [
      { ...EARLY, quantity: 5 },
      { ...REGULAR, opensAt: inHours(48) },
    ],
    salesOpenAt: inHours(1),
  });
  await page.goto(show.path);
  const prices = page.getByRole('list', { name: 'Prices' });
  await expect(prices.getByRole('listitem')).toHaveText([
    new RegExp(`Early bird.*When sales open, 5 tickets.*${EARLY_IN_FULL}`),
    new RegExp(`Regular.*From .*${REGULAR_IN_FULL}`),
  ]);
  await fitsOnAPhone(page);

  await show.organizer.put(`/v1/events/${show.eventId}/opening`, {
    data: { salesOpenAt: null, waitingRoom: false },
  });
  await openEventSignedIn(page, show);
  await expect(prices.getByRole('listitem').first()).toHaveText(/On sale now/);
  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: `Pay ${EARLY_IN_FULL}` }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
});

test('nobody pays more than they saw without being asked, also when the page has not heard of it', async ({
  page,
}) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 3 }, REGULAR] });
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
  await openEventSignedIn(page, show);
  await openSeats(page);
  for (const number of [9, 10]) {
    await page.getByRole('gridcell', { name: new RegExp(`^Row B, seat ${number}\\b`) }).click();
  }
  await takeSeats(show, 0, 3);
  const hold = page.getByRole('button', { name: 'Hold 2 tickets' });
  await hold.focus();
  await page.keyboard.press('Enter');
  const said = page.getByRole('alert').filter({ hasText: 'Early bird has just sold out' });
  await expect(said).toContainText('2 tickets are ₹5,177 now, not ₹3,106.20. Nothing is held yet.');
  await expect(hold).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/checkout/**');
  await expect(page.getByRole('button', { name: /^Pay ₹5,177/ })).toBeVisible();
});

test('a page that stands open says when a batch sells out while something is picked', async ({
  page,
}) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 3 }, REGULAR] });
  await openEventSignedIn(page, show);
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row B, seat 10\b/ }).click();
  await takeSeats(show, 0, 3);
  await expect(page.getByText('Early bird has just sold out')).toBeVisible();
  await expect(
    page.getByText(
      `1 ticket is ${REGULAR_IN_FULL} now, not ${EARLY_IN_FULL}. Nothing is held yet.`,
    ),
  ).toBeVisible();
});

test('a higher price is also announced after a hold that got no answer', async ({ page }) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 3 }, REGULAR] });
  await openEventSignedIn(page, show);
  await page.route(HOLDS, (route) => route.abort(), { times: 1 });
  await pressHoldForSeat(page, 'B', 10);
  await expect(page.locator('.toast')).toContainText('We could not tell if your tickets are held');
  await takeSeats(show, 0, 3);
  await expect(
    page.getByText(
      `1 ticket is ${REGULAR_IN_FULL} now, not ${EARLY_IN_FULL}. Nothing is held yet.`,
    ),
  ).toBeVisible();
});

test('whoever holds the last ticket of a batch is not told that nothing is held, also when the answer got lost', async ({
  page,
}) => {
  const show = await createShowOnSale({
    venue: {
      sections: [
        {
          name: 'Stalls',
          kind: 'general_admission',
          priceMinor: REGULAR.priceMinor,
          capacity: 20,
        },
      ],
    },
    batches: [{ ...EARLY, quantity: 1 }, REGULAR],
  });
  await openEventSignedIn(page, show);
  await loseAnswerOnce(page, HOLDS);
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await expect(page.getByText(/^They stay held until /)).toBeVisible();
  await expect(page.getByText('Only 19 left')).toBeVisible();
  await expect(page.getByText(/Nothing is held yet/)).toHaveCount(0);
});

test('whoever signs in to hold a ticket hears that its batch sold out meanwhile', async ({
  page,
}) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 3 }, REGULAR] });
  await page.goto(show.path);
  await pressHoldForSeat(page, 'B', 10);
  await page.waitForURL(`/${show.slug}/sign-in?*`);
  await takeSeats(show, 0, 3);
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}*`);
  await expect(page.getByText('Early bird has just sold out')).toBeVisible();
  await expect(
    page.getByText(
      `1 ticket is ${REGULAR_IN_FULL} now, not ${EARLY_IN_FULL}. Nothing is held yet.`,
    ),
  ).toBeVisible();
});

test('between two batches a page says when the next tickets open, and lets buyers choose once they do', async ({
  page,
}) => {
  const show = await createShowOnSale({
    ...stallsOnly,
    batches: [
      { ...EARLY, quantity: 2 },
      { ...REGULAR, opensAt: inHours(20) },
    ],
  });
  await openEventSignedIn(page, show);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
  await takeSeats(show, 0, 2);
  await expect(page.getByRole('heading', { name: /^Next tickets / })).toBeVisible();
  await expect(page.getByText('The next tickets open then.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toHaveCount(0);
  await page.goto(`/${show.slug}`);
  await expect(page.getByRole('link', { name: new RegExp(show.name) }).first()).toContainText(
    /Next tickets/,
  );

  const changed = await show.organizer.put(`/v1/events/${show.eventId}/batches`, {
    data: { ticketType: 'Stalls', batches: [{ ...EARLY, quantity: 2 }, REGULAR] },
  });
  expect(changed.ok(), await changed.text()).toBe(true);
  await page.goto(show.path);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
});

test('a page that stands open passes the end of a batch and the opening of the next one by its own clock', async ({
  page,
}) => {
  const show = await createShowOnSale({
    ...stallsOnly,
    batches: [
      { ...EARLY, endsAt: inHours(2) },
      { ...REGULAR, opensAt: inHours(4) },
    ],
  });
  await page.clock.install();
  await openEventSignedIn(page, show);
  const sections = page.getByRole('region', { name: 'Choose your place' });
  await expect(sections.getByText(EARLY_IN_FULL).first()).toBeVisible();
  // The server draws the prices too, and time that passes before the page's code is there goes unnoticed
  await waitUntilInteractive(page.getByRole('button', { name: 'Pick seats in Stalls' }));
  await page.clock.fastForward('02:01:00');
  await expectHeading(page, /^Next tickets /);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toHaveCount(0);

  await page.clock.fastForward('02:00:00');
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row A, seat 4\b/ }).click();
  await expect(page.getByRole('button', { name: 'Hold 1 ticket' })).toBeVisible();
  await expect(page.getByText(REGULAR_IN_FULL).first()).toBeVisible();
});

test('between two batches the waiting room says when the next tickets open, and one can join the draw for them', async ({
  page,
}) => {
  const batches = [
    { ...EARLY, quantity: 2 },
    { ...REGULAR, opensAt: inHours(20) },
  ];
  const show = await createShowOnSale({ ...stallsOnly, waitingRoom: true, batches });
  const sold = await show.organizer.post(`/v1/holds/${await takeSeats(show, 0, 2)}/confirm`);
  expect(sold.ok(), await sold.text()).toBe(true);
  await page.clock.install();
  await openSigningIn(page, show, 'Sign in to join');
  await expectHeading(page, /^Next tickets /);
  await expect(page.getByText(/Everyone who joins by then gets a random place/)).toBeVisible();
  await page.getByRole('button', { name: 'Join the waiting room' }).click();
  await expectHeading(page, 'You are in the draw');

  const changed = await show.organizer.put(`/v1/events/${show.eventId}/batches`, {
    data: { ticketType: 'Stalls', batches: [batches[0], REGULAR] },
  });
  expect(changed.ok(), await changed.text()).toBe(true);
  await expectHeadingInTime(page, 'It is your turn');
  await expect(page.getByText(REGULAR_IN_FULL).first()).toBeVisible();
});

const earlyOnesGo = async (page: Page, show: Show, tickets: number): Promise<void> => {
  await takeSeats(show, 0, tickets);
  await setTabHidden(page, true);
  await setTabHidden(page, false);
  await expect(page.getByText(`${tickets} being paid for`).first()).toBeVisible();
};
const batchesOf = async ({ organizer, eventId }: Show) =>
  (
    (await (await organizer.get(`/v1/events/${eventId}`)).json()) as {
      ticketTypes: { name: string; batches: { name: string; priceMinor: number }[] }[];
    }
  ).ticketTypes
    .find(({ name }) => name === 'Stalls')!
    .batches.map(({ name, priceMinor }) => `${name} ${priceMinor}`);

test('a batch that is taken away in the form while its turn comes stays, and so does the one behind it', async ({
  page,
}) => {
  const show = await createShowOnSale({
    batches: [
      { ...EARLY, quantity: 2 },
      { name: 'Second release', priceMinor: 200_000, quantity: 3 },
      { name: 'Third release', priceMinor: 220_000, quantity: 2 },
      REGULAR,
    ],
  });
  const before = await batchesOf(show);
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const change = page.getByRole('button', { name: 'Change the batches of Stalls' });
  await change.click();
  const [second, third] = ['Second release', 'Third release'].map((name) =>
    page.getByRole('group', { name }),
  );
  await second!.getByRole('button', { name: /^Remove/ }).click();
  await earlyOnesGo(page, show, 2);
  await expect(second!).toHaveCount(0);
  await expect(third!).toBeVisible();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page
      .getByRole('alert')
      .getByText(
        'Second release is on sale by now, so only its number of tickets and its end can change. Press Cancel to see the batches as they are now, then change them again.',
      )
      .first(),
  ).toBeVisible();
  expect(await batchesOf(show)).toEqual(before);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await change.click();
  await expect(third!).toBeVisible();
  await expect(second!.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await expect(
    page.getByText('Early bird has opened or ended, and stays as buyers know it.'),
  ).toBeVisible();
});

test('a price that is typed for a batch while its turn comes is not said to be saved', async ({
  page,
}) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 2 }, REGULAR] });
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Change the batches of Stalls' }).click();
  const price = page.getByRole('textbox', { name: 'Price of Regular' });
  await price.fill('3000');
  await earlyOnesGo(page, show, 2);
  await expect(price).toHaveValue('3000');
  const why = page
    .getByRole('alert')
    .getByText(/Early bird and Regular have opened or ended meanwhile\./)
    .first();
  for (const typed of ['3000', '']) {
    await price.fill(typed);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(why).toBeVisible();
  }
  await expect(page.locator('.toast')).toContainText('Not saved: the batches of');
  expect(await batchesOf(show)).toEqual(['Early bird 150000', 'Regular 250000']);
});

test('an organizer gives a batch that is on sale another number, and ends it, while buyers keep what they have', async ({
  page,
}) => {
  const show = await createShowOnSale({ batches: [{ ...EARLY, quantity: 9 }, REGULAR] });
  await takeSeats(show, 0, 2);
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const early = page.getByRole('list', { name: 'Batches of Stalls' }).getByRole('listitem').first();
  const change = page.getByRole('button', { name: 'Change the batches of Stalls' });
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const row = page.getByRole('group', { name: 'Early bird' });
  const tickets = row.getByRole('textbox', { name: 'Tickets' });

  await change.click();
  await expect(
    page.getByText(
      'Early bird is on sale. The number of tickets and the end can change. The name and the price stay, because buyers know them.',
    ),
  ).toBeVisible();
  await expect(row.getByRole('textbox')).toHaveCount(1);
  await tickets.fill('1');
  await save.click();
  await expect(
    page.getByText('2 are sold or being paid for, so it cannot have fewer.'),
  ).toBeVisible();
  await tickets.fill('4');
  await fitsOnAPhone(page);
  await save.click();
  await expect(page.locator('.toast')).toContainText('Saved: the batches of');
  await expect(early).toHaveText(/On sale now, 4 tickets.*0 of 4 sold, 2 being paid for/);

  await change.click();
  await row.getByRole('switch', { name: 'End it now' }).check();
  await expect(
    row.getByText(
      'It is over as soon as you save. Whoever is paying at that moment keeps this price.',
    ),
  ).toBeVisible();
  await expect(row.getByRole('switch', { name: 'Ends at a set time' })).toHaveCount(0);
  await save.click();
  await expect(early).toHaveText(/Over/);
  await expect(
    page.getByRole('list', { name: 'Batches of Stalls' }).getByRole('listitem').nth(1),
  ).toHaveText(/On sale now/);
});

test('an early bird that the door has sold before sales open keeps its price, and its end can still change', async ({
  page,
}) => {
  const show = await createShowOnSale({
    batches: [{ ...EARLY, quantity: 3, opensAt: inHours(30), endsAt: inHours(48) }, REGULAR],
    salesOpenAt: inHours(24),
  });
  const sold = await show.organizer.post(`/v1/holds/${await takeSeats(show, 0, 1)}/confirm`);
  expect(sold.ok(), await sold.text()).toBe(true);
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const early = page.getByRole('list', { name: 'Batches of Stalls' }).getByRole('listitem').first();
  await expect(early).toHaveText(/Early bird.*3 tickets, until .*1 of 3 sold.*₹1,500/);

  await page.getByRole('button', { name: 'Change the batches of Stalls' }).click();
  await expect(
    page.getByText(
      'Only the times of Early bird can change. The rest stays, because somebody has tickets already or a later batch is over.',
    ),
  ).toBeVisible();
  const row = page.getByRole('group', { name: 'Early bird' });
  await expect(row).toContainText('3 tickets');
  await expect(row.getByRole('textbox')).toHaveCount(0);
  await expect(row.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await row.getByRole('switch', { name: 'Ends at a set time' }).uncheck();
  const opensLater = row.getByRole('switch', { name: 'Opens at a set time' });
  await opensLater.uncheck();
  await expect(row.getByText('Opens when sales open.')).toBeVisible();
  await opensLater.check();
  await fitsOnAPhone(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Saved: the batches of');
  await expect(early).toHaveText(/3 tickets(?!, until).*1 of 3 sold/);
});

test('an organizer sells in batches, reads what each has sold, and changes one that has not opened', async ({
  page,
}) => {
  const show = await createShowOnSale();
  const setup = (await (await show.organizer.get(`/v1/events/${show.eventId}`)).json()) as {
    venueId: string;
    ticketTypes: object[];
  };
  const draft = await show.organizer.post('/v1/events', {
    data: {
      venueId: setup.venueId,
      name: 'Batched',
      type: 'indie-and-rock',
      startsAt: '2030-02-20T14:30:00.000Z',
      ticketTypes: setup.ticketTypes.map((type) => ({
        ...type,
        id: undefined,
        batches: undefined,
      })),
    },
  });
  expect(draft.ok(), await draft.text()).toBe(true);
  const { id } = (await draft.json()) as { id: string };
  await openDashboard(page, show, `/shows/${id}/edit?step=tickets`);

  const stalls = page.getByRole('group', { name: 'Stalls', exact: true });
  await stalls.getByRole('switch', { name: 'Sell in batches' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(stalls.getByText('Type a price.')).toBeVisible();
  const early = stalls.getByRole('group', { name: 'Early bird' });
  await early.getByRole('textbox', { name: 'Price' }).fill('3000');
  await early.getByRole('textbox', { name: 'Tickets' }).fill('5');
  await expect(stalls.getByText(/Prices never fall/)).toBeVisible();
  await early.getByRole('textbox', { name: 'Price' }).fill('1500');
  await stalls.getByRole('button', { name: 'Add a batch' }).click();
  await page.keyboard.type('Second release');
  const second = stalls.getByRole('group', { name: 'Second release' });
  await second.getByRole('button', { name: /^Remove/ }).focus();
  await page.keyboard.press('Enter');
  await expect(second).toHaveCount(0);
  await expect(stalls.getByRole('button', { name: 'Add a batch' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second release');
  await second.getByRole('textbox', { name: 'Price' }).fill('2000');
  await second.getByRole('textbox', { name: 'Tickets' }).fill('5');
  await second.getByRole('switch', { name: 'Opens at a set time' }).check();
  await chooseDay(page, 'Opening day', 20, { nextMonth: true });
  await chooseOption(page, 'Opening time', '10:00 am');
  await fitsOnAPhone(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByText(
      /Early bird: ₹1,500, 5 tickets\. Then Second release: ₹2,000, from .*, 5 tickets\. Then Regular: ₹2,500\./,
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page
    .getByRole('alertdialog', { name: 'Put Batched on sale?' })
    .getByRole('button', { name: 'Put on sale' })
    .click();
  await page.waitForURL(`**/dashboard/shows/${id}`);

  await takeSeats({ ...show, eventId: id }, 0, 2);
  await page.reload();
  const batches = page.getByRole('list', { name: 'Batches of Stalls' });
  await expect(batches.getByRole('listitem').first()).toHaveText(
    /Early bird.*On sale now, 5 tickets.*0 of 5 sold, 2 being paid for.*₹1,500/,
  );
  await page.getByRole('button', { name: 'Change the batches of Stalls' }).click();
  await expect(page.getByText(/^Early bird is on sale\./)).toBeVisible();
  await page
    .getByRole('group', { name: 'Second release' })
    .getByRole('textbox', { name: 'Tickets' })
    .fill('8');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Saved: the batches of Batched');
  await expect(batches.getByRole('listitem').nth(1)).toHaveText(/8 tickets/);
  await fitsOnAPhone(page);
});
