import { expect, type Page, test } from '@playwright/test';
import type { EventSetup, Json, ShowDates } from '@kataar/shared';
import {
  buySeat,
  fakeRazorpay,
  holdSeat,
  openDashboard,
  openSeats,
  roomOf,
  type Show,
  showOnSale,
  signInFromHere,
} from '@e2e/support';
import { floorOnly } from '@e2e/venues';

/** Tuesdays at 8 pm in India. */
const TUESDAYS = [
  '2030-01-15T14:30:00.000Z',
  '2030-01-22T14:30:00.000Z',
  '2030-01-29T14:30:00.000Z',
];

const datesOf = async ({ organizer, eventId }: Show) =>
  ((await (await organizer.get(`/v1/events/${eventId}/dates`)).json()) as Json<ShowDates>).shows;
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** Signs a buyer in on the page of an event. */
const signInAt = async (page: Page, path: string) => {
  await page.goto(path);
  await signInFromHere(page);
};
const callOff = async ({ organizer, eventId }: Show) =>
  expect((await organizer.post(`/v1/events/${eventId}/cancel`)).status()).toBe(202);
const isOff = (page: Page) =>
  expect(page.getByRole('heading', { name: 'This event is cancelled' })).toBeVisible();
const cancel = async (page: Page, button: string, question: string) => {
  await page.getByRole('button', { name: button }).click();
  await page
    .getByRole('alertdialog', { name: question })
    .getByRole('button', { name: button })
    .click();
};

test('one date of a series is cancelled: its buyer gets the money back, and the other dates go on', async ({
  page,
  browser,
}) => {
  const show = await showOnSale({
    name: 'Fort Trek',
    category: 'outdoors',
    type: 'treks',
    startsAt: TUESDAYS[0],
    moreDates: TUESDAYS.slice(1),
  });
  const [, second] = await datesOf(show);
  const path = `/${show.slug}/events/${second!.id}`;
  const theirs = await (await browser.newContext()).newPage();
  const razorpay = await fakeRazorpay(theirs);
  await signInAt(theirs, path);
  await buySeat(theirs, 'B', 4);
  // It leads to all their tickets of the store until the new one is known
  const toTicket = theirs.getByRole('link', { name: 'Show ticket' });
  await expect(toTicket).toHaveAttribute('href', /\/tickets\/\w/);
  const ticket = await toTicket.getAttribute('href');

  await openDashboard(page, show, `/shows/${second!.id}`);
  const question = page.getByRole('alertdialog', { name: 'Cancel Tue 22 Jan, 8:00 pm?' });
  await page.getByRole('button', { name: 'Cancel this date' }).click();
  await expect(question).toContainText(
    '1 person gets an email now and all their money back. The other dates stay as they are. This cannot be undone.',
  );
  await question.getByRole('button', { name: 'Keep it' }).click();
  await expect(question).toBeHidden();
  await cancel(page, 'Cancel this date', 'Cancel Tue 22 Jan, 8:00 pm?');
  await expect(page.locator('.toast')).toContainText('Cancelled: Fort Trek');
  // Under its name, and in the list of its dates
  await expect(page.getByText('Cancelled', { exact: true })).toHaveCount(2);
  await expect(
    page.getByText(
      '0 of 1 order is refunded. 1 is underway. It goes on without you, so you can close this page.',
    ),
  ).toBeVisible();
  for (const gone of ['Cancel this date', 'Reopen sales']) {
    await expect(page.getByRole('button', { name: gone })).toHaveCount(0);
  }

  // The buyer
  await theirs.goto(path);
  await expect(theirs.getByRole('heading', { name: 'Tue 22 Jan is cancelled' })).toBeVisible();
  await expect(
    theirs.getByText(
      'The organizer called it off. Everyone with a ticket gets all their money back. The other dates go ahead.',
    ),
  ).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Pick seats in Stalls' })).toHaveCount(0);
  await expect(theirs.getByRole('link', { name: 'See where your money is' })).toBeVisible();
  expect(await fits(theirs)).toBe(true);
  await theirs.goto(ticket!);
  await expect(
    theirs.getByText(
      'The organizer has cancelled this event, so this ticket will not open the gate.',
      { exact: false },
    ),
  ).toBeVisible();
  await expect(theirs.getByRole('img', { name: 'Entry code' })).toHaveCount(0);
  await theirs.getByRole('link', { name: 'See where your money is' }).click();
  await expect(
    theirs.getByText('Indie Nights cancelled this event. You get back everything you paid.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    theirs.getByText('On its way. Banks usually take 5 to 7 working days.', { exact: false }),
  ).toBeVisible();

  await razorpay.refundIs('processed');
  await expect(
    page.getByText('The order is refunded. Banks usually take 5 to 7 working days to show it.'),
  ).toBeVisible();
  expect(await fits(page)).toBe(true);

  // Everybody else goes on to a date that takes place
  await theirs.goto(path);
  await theirs.getByRole('link', { name: 'See the other dates' }).click();
  await theirs.waitForURL(`/${show.slug}/events/${show.eventId}`);
  const off = theirs.getByRole('radio', { name: /^Tue 22 Jan/ });
  // The dates of a series are kept for a while
  await expect(async () => {
    await theirs.reload();
    await expect(off).toHaveAccessibleName(/Cancelled/, { timeout: 500 });
  }).toPass();
  await expect(off).toBeDisabled();
  await expect(theirs.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
});

test('an event is cancelled whose tickets were sold at the box office, and the organizer reads what is left to do', async ({
  page,
}) => {
  const show = await showOnSale();
  const { sections } = (await (
    await show.organizer.get(`/v1/events/${show.eventId}/sales`)
  ).json()) as { sections: { id: string; name: string }[] };
  const generalAdmission = [
    { sectionId: sections.find(({ name }) => name === 'Floor')!.id, quantity: 2 },
  ];
  const hold = (await (
    await show.organizer.post(`/v1/events/${show.eventId}/holds`, { data: { generalAdmission } })
  ).json()) as { id: string };
  expect((await show.organizer.post(`/v1/holds/${hold.id}/confirm`)).ok()).toBe(true);

  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Cancel this event' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(
    /Nobody whom we can write to has a ticket\. ₹[\d,]+ of 1 order was not paid through Kataar, so you give that back yourself\. This cannot be undone\./,
  );
  await page.keyboard.press('Escape');
  await cancel(page, 'Cancel this event', `Cancel ${show.name}?`);
  await expect(
    page.getByText('Nobody had paid through Kataar, so there is no money to send back.'),
  ).toBeVisible();
  await page
    .getByRole('region', { name: 'You give this back yourself' })
    .getByRole('link', { name: /^Order / })
    .click();
  await expect(
    page.getByText(
      'The event is cancelled. This was paid outside Kataar, so give it back where it was paid.',
    ),
  ).toBeVisible();
  await page.goto('/dashboard/orders?status=cancelled');
  await expect(
    page.getByRole('link', { name: /Box office.*2 tickets, event cancelled/ }),
  ).toBeVisible();
  await page.goto('/dashboard/shows');
  await expect(
    page.getByRole('link', { name: new RegExp(show.name) }).filter({ hasText: 'Cancelled' }),
  ).toBeVisible();
});

test('a refund that is refused after an event was cancelled leads to its order, the buyer reads that it is still owed, and one button tries again', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  const theirs = await (await browser.newContext()).newPage();
  const razorpay = await fakeRazorpay(theirs);
  await signInAt(theirs, show.path);
  await buySeat(theirs, 'B', 4);
  await callOff(show);
  await razorpay.refundIs('failed');

  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(
    page.getByText(
      '0 of 1 order is refunded. 1 was refused by the payment company, and needs you.',
    ),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Open the refused ones' }).click();
  await page
    .getByRole('link', { name: /Refund refused/ })
    .filter({ hasText: '₹' })
    .click();
  await expect(page.getByRole('button', { name: 'Try the refund again' })).toBeVisible();

  await theirs.goto('/tickets');
  await expect(
    theirs.getByText('Not sent: the payment company refused it. You are still owed this money.', {
      exact: false,
    }),
  ).toBeVisible();

  await page.goto(`/dashboard/shows/${show.eventId}`);
  await page.route('**/refunds/retry', (route) => route.abort(), { times: 1 });
  const again = page.getByRole('button', { name: 'Try the refused one again' });
  await again.click();
  await expect(page.getByRole('region', { name: 'Refunds' }).getByRole('alert')).toBeVisible();
  await again.press('Enter');
  await expect(
    page.locator('.toast').filter({ hasText: 'On their way again: 1 refund' }),
  ).toBeVisible();
  const howFar = page.getByText('0 of 1 order is refunded. 1 is underway.', { exact: false });
  await expect(howFar).toBeFocused();
  await expect(again).toHaveCount(0);
  await razorpay.refundIs('processed');
  await expect(
    page.getByText('The order is refunded. Banks usually take 5 to 7 working days to show it.'),
  ).toBeVisible();
});

test('the last date leads to the pass that has to be cancelled first', async ({ page }) => {
  const show = await showOnSale({
    venue: floorOnly,
    floorPlaces: 60,
    free: true,
    startsAt: TUESDAYS[0],
    moreDates: [TUESDAYS[1]!],
  });
  const [first, last] = await datesOf(show);
  const setup = (await (
    await show.organizer.get(`/v1/events/${show.eventId}`)
  ).json()) as Json<EventSetup>;
  const ticketTypes = setup.ticketTypes.map(({ name, currency, priceMinor, sectionIds }) => ({
    name,
    currency,
    priceMinor,
    sectionIds,
  }));
  const data = {
    venueId: setup.venueId,
    name: 'Both Tuesdays',
    passFor: show.eventId,
    startsAt: TUESDAYS[0],
    endsAt: TUESDAYS[1],
    ticketTypes,
    sectionLimits: [{ sectionId: ticketTypes[0]!.sectionIds[0], places: 40 }],
  };
  const pass = (await (await show.organizer.post('/v1/events', { data })).json()) as { id: string };
  expect((await show.organizer.post(`/v1/events/${pass.id}/publish`)).ok()).toBe(true);

  // The other date is cancelled elsewhere while this page stands open
  await openDashboard(page, show, `/shows/${last!.id}`);
  const button = page.getByRole('button', { name: 'Cancel this date' });
  await expect(button).toBeVisible();
  await callOff({ ...show, eventId: first!.id });
  await button.click();
  await expect(
    page.getByText(
      'This is the last date that is not cancelled, and there is still a pass for all dates. Cancel the pass first.',
      { exact: false },
    ),
  ).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  const toPass = page.getByRole('link', { name: 'Open the pass' });
  await expect(toPass).toBeFocused();
  await toPass.click();
  await page.waitForURL(`/dashboard/shows/${pass.id}`);
  await cancel(page, 'Cancel this event', 'Cancel Both Tuesdays?');
  await expect(
    page.getByText('Nobody had paid through Kataar, so there is no money to send back.'),
  ).toBeVisible();

  await page.goto(`/dashboard/shows/${last!.id}`);
  await button.click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
});

test('without a connection nothing looks cancelled, and pressing again works', async ({ page }) => {
  const show = await showOnSale();
  const asked = '**/v1/events/*/cancellation';
  await page.route(asked, (route) => route.abort());
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const panel = page.getByRole('region', { name: 'Cancel this event' });
  await expect(panel.getByRole('alert')).toContainText('We could not reach Kataar');
  await expect(panel.getByRole('button', { name: 'Cancel this event' })).toHaveCount(0);
  await page.unroute(asked);
  await panel.getByRole('button', { name: 'Try again' }).click();

  await page.route('**/v1/events/*/cancel', (route) => route.abort(), { times: 1 });
  await panel.getByRole('button', { name: 'Cancel this event' }).click();
  const question = page.getByRole('alertdialog');
  const confirm = question.getByRole('button', { name: 'Cancel this event' });
  await confirm.click();
  await expect(question.getByRole('alert')).toBeVisible();
  await expect(page.getByText('Cancelled', { exact: true })).toHaveCount(0);

  await page.route(asked, (route) => route.abort());
  await confirm.click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  const refunds = page.getByRole('region', { name: 'Refunds' });
  await expect(refunds.getByRole('alert')).toContainText('We could not reach Kataar');
  await page.unroute(asked);
  await refunds.getByRole('button', { name: 'Try again' }).click();
  await expect(
    refunds.getByText('Nobody had paid through Kataar, so there is no money to send back.'),
  ).toBeVisible();
});

test('on the narrowest phone, and with nothing but a keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const show = await showOnSale({
    name: 'Fort Trek',
    free: true,
    startsAt: TUESDAYS[0],
    moreDates: TUESDAYS.slice(1),
  });
  const [, second] = await datesOf(show);
  await openDashboard(page, show, `/shows/${second!.id}`);
  const question = page.getByRole('alertdialog', { name: 'Cancel Tue 22 Jan, 8:00 pm?' });
  const button = page.getByRole('button', { name: 'Cancel this date' });
  await button.press('Enter');
  // The way out comes first, for whoever presses twice
  const keep = question.getByRole('button', { name: 'Keep it' });
  await expect(keep).toBeFocused();
  expect(await fits(page)).toBe(true);
  expect(await question.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press('Enter');
  await expect(question).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(keep).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(question.getByRole('button', { name: 'Cancel this date' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Refunds' })).toBeVisible();
  // The button is gone, and the keyboard goes on from the top of the page
  await expect(page.locator('#main')).toBeFocused();
  expect(await fits(page)).toBe(true);

  await page.goto(show.path);
  const off = page.getByRole('radio', { name: /^Tue 22 Jan.*Cancelled/ });
  await expect(off).toBeDisabled();
  expect(await fits(page)).toBe(true);
  await page.getByRole('radio', { name: /^Tue 15 Jan/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: /^Tue 29 Jan/ })).toBeChecked();
});

test('whoever had just paid as the event was cancelled reads that it is off, and not that they were late', async ({
  page,
}) => {
  const show = await showOnSale();
  const razorpay = await fakeRazorpay(page, { confirms: 'later' });
  await signInAt(page, show.path);
  await holdSeat(page, 'B', 4);
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Confirming your payment' }),
  ).toBeVisible();
  await callOff(show);
  await razorpay.confirm();
  await expect(page.getByRole('heading', { level: 1, name: 'Refund on its way' })).toBeVisible();
  await expect(
    page.getByText(
      'The organizer has cancelled this event, so there are no tickets. All of it goes back to you.',
      { exact: false },
    ),
  ).toBeVisible();
});

test('a page that stands open says that the event is off as soon as somebody wants tickets', async ({
  page,
}) => {
  const show = await showOnSale();
  await signInAt(page, show.path);
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row B, seat 4\b/ }).click();
  const hold = page.getByRole('button', { name: 'Hold 1 ticket' });
  await expect(hold).toBeEnabled();
  await callOff(show);
  await hold.click();
  await isOff(page);
  await expect(page.getByText('stays valid', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toHaveCount(0);
});

test('whoever waits for sales to open is told that the event is off, without loading the page again', async ({
  page,
}) => {
  const show = await showOnSale({ waitingRoom: true, salesOpenAt: '2030-01-10T06:30:00.000Z' });
  await page.clock.install();
  await signInAt(page, show.path);
  await page.getByRole('button', { name: 'Join the waiting room' }).click();
  await expect(page.getByRole('heading', { name: 'You are in the draw' })).toBeVisible();
  await callOff(show);
  await expect.poll(async () => (await roomOf(show)).state).toBe('closed');
  // The gate says only that it is closed. Why is told by the event, which a crowd asks for over half a minute
  await expect(async () => {
    await page.clock.fastForward(32_000);
    await expect(page.getByRole('heading', { name: 'This event is cancelled' })).toBeVisible({
      timeout: 1_500,
    });
  }).toPass({ timeout: 20_000 });
});

test('whoever is about to pay as the event is cancelled reads that it is off, and is not asked for money again', async ({
  page,
}) => {
  const show = await showOnSale();
  await signInAt(page, show.path);
  await holdSeat(page, 'B', 4);
  await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
  await callOff(show);

  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'This event is cancelled' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pay / })).toHaveCount(0);
});

test('somebody with free tickets reads on their order that the event is off', async ({ page }) => {
  const show = await showOnSale({ free: true });
  await signInAt(page, show.path);
  await page
    .getByRole('group', { name: 'Tickets for Floor' })
    .getByRole('button', { name: 'One more' })
    .click();
  await page.getByRole('button', { name: /^Hold 1 ticket/ }).click();
  await page.waitForURL('**/checkout/**');
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  await callOff(show);

  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'This event is cancelled' }),
  ).toBeVisible();
  await page.goto(show.path);
  await expect(page.getByText('The organizer called it off.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'What Indie Nights has on' })).toBeVisible();
});
