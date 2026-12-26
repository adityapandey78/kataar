import { expect, type Page, test } from '@playwright/test';
import type { EventSetup, Json, VenueList } from '@kataar/shared';
import { GATE_URL } from '@e2e/addresses';
import {
  buySeat,
  fakeRazorpay,
  holdSeat,
  listKeptKeys,
  setTabHidden,
  openSigningIn,
  openEventSignedIn,
  setSalesOpening,
  openSeats,
  pressHoldForSeat,
  loadQueueFigures,
  refuseOnce,
  changeAnswer,
  loadRoom,
  expectHeading,
  expectHeadingInTime,
  type Show,
  openNewTicket,
  createShowOnSale,
  signInWithCode,
  takeSeats,
  holdBackRequests,
  loseAnswerOnce,
} from '@e2e/support';

test('a buyer goes from browsing to a ticket with a changing QR code', async ({ page }) => {
  const show = await createShowOnSale();
  await fakeRazorpay(page, { closeFirst: true });
  await openEventSignedIn(page, show);
  // In full from the first price on, so that nothing is added on the way to paying
  await expect(page.getByRole('main').getByText('₹2,588.50').first()).toBeVisible();
  await expect(
    page.getByText('Prices include a 3% booking fee and GST. Nothing is added later.'),
  ).toBeVisible();
  await holdSeat(page, 'B', 4);
  await expect(page.getByText('₹2,500 and a booking fee of ₹88.50, GST included')).toBeVisible();

  const pay = page.getByRole('button', { name: 'Pay ₹2,588.50' });
  await pay.click(); // closes Razorpay's window without paying
  await expect(pay).toBeEnabled();
  await pay.click();

  await openNewTicket(page);
  await page.waitForURL(`/${show.slug}/tickets/*`);
  for (const [what, value] of [
    ['Row', 'B'],
    ['Seat', '4'],
  ] as const) {
    await expect(
      page
        .locator('.ticket dl > div')
        .filter({ has: page.getByText(what, { exact: true }) })
        .getByRole('definition'),
    ).toHaveText(value);
  }
  const qr = page.getByRole('img', { name: 'Entry code' });
  await expect(qr).toBeVisible();
  const first = await qr.innerHTML();
  await expect.poll(() => qr.innerHTML(), { timeout: 35_000 }).not.toBe(first);
});

test('a buyer knows who may come and where to enter before buying, and the ticket names their own gate', async ({
  page,
}) => {
  const show = await createShowOnSale({ free: true, city: 'Mumbai' });
  const { organizer, eventId } = show;
  const { venues } = (await (await organizer.get('/v1/venues')).json()) as Json<VenueList>;
  const { id: venueId, sections } = venues[0]!;
  const sectionId = (name: string) => sections.find((section) => section.name === name)!.id;
  const place = {
    address: '12, MG Road, Mumbai',
    coordinates: { latitude: 18.94252, longitude: 72.82341 },
    gates: [
      {
        name: 'Gate 4',
        note: 'Metro side',
        coordinates: { latitude: 18.94391, longitude: 72.82344 },
        sectionIds: [sectionId('Stalls')],
      },
      { name: 'Gate 1', note: null, coordinates: null, sectionIds: [sectionId('Floor')] },
    ],
  };
  expect((await organizer.put(`/v1/venues/${venueId}/place`, { data: place })).ok()).toBe(true);
  expect(
    (
      await organizer.put(`/v1/events/${eventId}/rules`, {
        data: { minAge: 18, languages: ['hi', 'en'], terms: 'No bags.' },
      })
    ).ok(),
  ).toBe(true);
  const seller = {
    legalName: 'Indie Nights LLP',
    address: '4, Lamp Street, Mumbai',
    email: 'hello@indie.test',
    phone: null,
    gstin: null,
  };
  expect((await organizer.put('/v1/organizer-profile', { data: seller })).ok()).toBe(true);

  await openEventSignedIn(page, show);
  await expect(page.getByText('From 18 years. In Hindi and English')).toBeVisible();
  const known = page.getByRole('region', { name: 'Good to know' });
  await expect(known.getByText('For Stalls. Metro side')).toBeVisible();
  const wayTo = (name: string) =>
    known.getByRole('link', { name: `Open in Google Maps to reach ${name} (new tab)` });
  await expect(wayTo('Rang Bhavan')).toHaveAttribute(
    'href',
    /google\.com\/maps\/dir\/\?api=1&destination=18\.94252%2C72\.82341$/,
  );
  await expect(wayTo('Gate 4')).toHaveAttribute('href', /destination=18\.94391%2C72\.82344$/);
  await expect(wayTo('Gate 1')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Terms' })).toContainText('No bags.');
  await expect(page.getByRole('region', { name: 'Who sells this' })).toContainText(
    'Indie Nights LLP',
  );

  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await openNewTicket(page);
  await expect(page.getByText('Enter by Gate 4')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Open in Google Maps to reach Gate 4 (new tab)' }),
  ).toHaveAttribute('href', /destination=18\.94391%2C72\.82344$/);
});

test('a paid order is confirmed even if the API is briefly too busy to say so', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 3);
  const pay = page.getByRole('button', { name: 'Pay ₹2,588.50' });
  await expect(pay).toBeVisible();

  const asked = await refuseOnce(page, '**/v1/store/*/holds/*', 429, {
    code: 'rate_limited',
    message: 'Too many requests; slow down',
  });
  await pay.click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  expect(asked()).toBeGreaterThan(1);
});

test('seats a buyer lets go of can be held again', async ({ page }) => {
  const show = await createShowOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 2);
  const letGo = page.getByRole('button', { name: 'Let these tickets go' });
  await letGo.click();
  const question = page.getByRole('alertdialog', { name: 'Let these tickets go?' });
  await expect(question.getByRole('button', { name: 'Keep them' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(letGo).toBeFocused();
  await letGo.click();
  await question.getByRole('button', { name: 'Let them go' }).click();
  await page.waitForURL(`**${show.path}`);
  await holdSeat(page, 'A', 2);
});

test('free tickets need no payment', async ({ page }) => {
  await openEventSignedIn(page, await createShowOnSale({ free: true }));
  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
});

test('everyone watching sees a seat go, and a second hold leads back to the first', async ({
  page,
  browser,
}) => {
  const show = await createShowOnSale();
  const watcher = await browser.newPage();
  await watcher.goto(show.path);
  await expect(watcher.getByText('Only 20 left')).toBeVisible();

  await openEventSignedIn(page, show);
  const secondTab = await page.context().newPage();
  await secondTab.goto(show.path);
  await expect(secondTab.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
  await page.bringToFront();
  await holdSeat(page, 'A', 7);
  await expect(watcher.getByText('Only 19 left')).toBeVisible();
  await watcher.close();

  // A tab that was open before knows nothing of that hold
  await secondTab.bringToFront();
  await pressHoldForSeat(secondTab, 'A', 8);
  await expect(secondTab.getByRole('link', { name: 'Finish paying' })).toBeInViewport();
  await secondTab.getByRole('link', { name: 'Finish paying' }).click();
  await secondTab.waitForURL('**/checkout/**');
});

test('the event page says which tickets somebody is holding or has, and asks nothing for those who are signed out', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await fakeRazorpay(page);
  let asked = 0;
  page.on('request', (request) => request.url().endsWith('/v1/account/tickets') && asked++);
  await page.goto(show.path);
  await expect(page.getByText('Only 20 left')).toBeVisible();
  expect(asked).toBe(0);

  await openEventSignedIn(page, show);
  await expect(page.getByRole('heading', { name: 'Choose your place' })).toBeInViewport();
  await holdSeat(page, 'B', 2);
  await page.goto('/tickets');
  await expect(page.getByText('1 ticket, ₹2,588.50')).toBeVisible();
  await page.goto(show.path);
  await expect(page.getByText('You already hold tickets here')).toBeVisible();
  await page.getByRole('link', { name: 'Finish paying' }).click();
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();

  await page.goto(show.path);
  await expect(page.getByText('You are going')).toBeVisible();
  await expect(page.getByText('1 ticket, Stalls B2')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Finish paying' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
  await page.getByRole('link', { name: 'Show ticket' }).click();
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();
});

test('a hold made in another tab stops a second one, until its time runs out', async ({
  page,
  context,
}) => {
  const show = await createShowOnSale();
  await page.clock.install();
  await openEventSignedIn(page, show);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
  const other = await context.newPage();
  await other.goto(show.path);
  await holdSeat(other, 'A', 1);

  await pressHoldForSeat(page, 'A', 2);
  await expect(page.getByText('You already hold tickets here')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Finish paying' })).toBeVisible();
  // Let go, which this tab only learns once the time is up
  await other.getByRole('button', { name: /^Let / }).click();
  await other.getByRole('alertdialog').getByRole('button', { name: /^Let / }).click();
  await other.waitForURL(({ pathname }) => pathname === show.path);
  await page.clock.fastForward(60 * 60_000);
  await expect(page.getByText('You already hold tickets here')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeEnabled();
});

const limitedEvent = async (
  { organizer, ...show }: Show,
  most: number,
  waitingRoom = false,
): Promise<Show> => {
  const { venueId, startsAt, ticketTypes } = (await (
    await organizer.get(`/v1/events/${show.eventId}`)
  ).json()) as Json<EventSetup>;
  const made = await organizer.post('/v1/events', {
    data: {
      venueId,
      name: 'Second Night',
      startsAt,
      waitingRoom,
      maxTicketsPerHold: most,
      maxTicketsPerPerson: most,
      ticketTypes: ticketTypes.map(({ id: _id, ...type }) => type),
    },
  });
  expect(made.ok(), await made.text()).toBe(true);
  const { id, name } = (await made.json()) as Json<EventSetup>;
  expect((await organizer.post(`/v1/events/${id}/publish`)).ok()).toBe(true);
  return { ...show, organizer, eventId: id, name, path: `/${show.slug}/events/${id}` };
};

const isLedToTheirTickets = async (page: Page, why: string): Promise<void> => {
  await expect(page.getByText(why)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Hold|Pick seats|Choose|Join)/ })).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'My tickets' }).click();
  await page.waitForURL('/tickets');
};

test('a buyer hears how many tickets they can still take, and is led to the ones they have once these are the most', async ({
  page,
}) => {
  const show = await limitedEvent(await createShowOnSale(), 2);
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'A', 1);

  await page.goto(show.path);
  await expect(page.getByText('Up to 2 tickets per person.')).toBeVisible();
  await openSeats(page);
  for (const seat of [2, 3]) {
    await page.getByRole('gridcell', { name: new RegExp(`^Row A, seat ${seat}\\b`) }).click();
  }
  await page.getByRole('button', { name: 'Hold 2 tickets' }).click();
  await expect(
    page.getByText(/^You can take 1 more ticket for this event\. Your places are still picked\./),
  ).toBeVisible();
  await page.getByRole('gridcell', { name: /^Row A, seat 3\b/ }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await page.waitForURL('**/checkout/**');
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();

  await page.goto(show.path);
  await pressHoldForSeat(page, 'A', 4);
  await isLedToTheirTickets(
    page,
    'You have 2 tickets for this event, the most for one person. What you picked was not held.',
  );
});

test('a buyer who has the most tickets does not join the waiting room again', async ({ page }) => {
  const show = await limitedEvent(await createShowOnSale(), 1, true);
  await fakeRazorpay(page);
  await openSigningIn(page, show, 'Sign in to join');
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await expectHeading(page, 'It is your turn');
  await buySeat(page, 'A', 1);

  await page.goto(show.path);
  await page.getByRole('button', { name: 'Join again' }).click();
  await isLedToTheirTickets(page, 'You have 1 ticket for this event, the most for one person.');
});

declare global {
  interface Window {
    /** How the stand-in for Cloudflare's check behaves (`apps/api/test/fakes/turnstile.ts`). */
    fakeCheck?: 'asks' | 'fails';
  }
}
const checkThat = (page: Page, behaviour?: 'asks' | 'fails') =>
  page.evaluate((how) => {
    window.fakeCheck = how;
  }, behaviour);

test('a buyer whom the check wants to see answers it over the seats, or goes back to them', async ({
  page,
  isMobile,
}) => {
  const show = await createShowOnSale();
  await page.clock.install();
  await openEventSignedIn(page, show);
  await checkThat(page, 'asks');
  await pressHoldForSeat(page, 'A', 1);
  const check = page.getByRole('dialog', { name: 'One quick check' });
  const human = check.getByRole('button', { name: 'Verify you are human' });
  await expect(human).toBeFocused();
  await (isMobile
    ? check.getByRole('button', { name: 'Not now' }).click()
    : page.keyboard.press('Escape'));
  await expect(check).toBeHidden();
  await expect(
    page.getByText('The check comes first. Press the button again when you are ready.'),
  ).toBeVisible();

  const holdTicket = page.getByRole('button', { name: 'Hold 1 ticket' });
  await holdTicket.click();
  await expect(human).toBeVisible();
  await page.clock.fastForward(60_000);
  await human.click();
  await page.waitForURL('**/checkout/**');
});

test('a check that fails or is blocked is said, and the seats stay picked for another try', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await page.clock.install();
  await openEventSignedIn(page, show);
  await page.route('**/api.js*', (route) => route.abort());
  await pressHoldForSeat(page, 'A', 1);
  const blocked = page.getByText(/^The check could not load\. Turn off your ad blocker/);
  await expect(blocked).toBeVisible();

  // Neither comes nor fails
  await page.unroute('**/api.js*');
  await page.route('**/api.js*', () => {});
  const holdTicket = page.getByRole('button', { name: 'Hold 1 ticket' });
  const asked = page.waitForRequest('**/api.js*');
  await holdTicket.click();
  await asked;
  await expect(blocked).toBeHidden();
  await page.clock.fastForward(20_000);
  await expect(blocked).toBeVisible();

  await page.unroute('**/api.js*');
  await checkThat(page, 'fails');
  await holdTicket.click();
  await expect(page.getByText('The check did not work. Try again.')).toBeVisible();

  await checkThat(page);
  await holdTicket.click();
  await page.waitForURL('**/checkout/**');
});

const HOLDS = '**/v1/store/*/events/*/holds';

const openInsideRoom = async (page: Page, show: Show): Promise<void> => {
  await openSigningIn(page, show, 'Sign in to join');
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await expectHeading(page, 'It is your turn');
};

test('the check stands before the waiting room, and not again before the seats', async ({
  page,
}) => {
  await openSigningIn(page, await createShowOnSale({ waitingRoom: true }), 'Sign in to join');
  await checkThat(page, 'asks');
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await page.getByRole('button', { name: 'Verify you are human' }).click();
  await expectHeading(page, 'It is your turn');
  await holdSeat(page, 'A', 1);
});

test('whose turn is over when they press Hold is told that nothing was held', async ({ page }) => {
  await openInsideRoom(page, await createShowOnSale({ waitingRoom: true }));
  await refuseOnce(page, HOLDS, 403, { code: 'hold.not_admitted', message: 'Your turn is over' });
  await pressHoldForSeat(page, 'A', 1);
  await expectHeading(page, 'Thank you for waiting');
  await expect(page.getByText('The place you picked was not held')).toBeVisible();
});

test('a turn that ends while places are being held does not lose them', async ({ page }) => {
  await page.clock.install();
  await openInsideRoom(page, await createShowOnSale({ waitingRoom: true }));
  const letGo = await holdBackRequests(page, HOLDS);
  const asked = page.waitForRequest(HOLDS);
  await pressHoldForSeat(page, 'A', 1);
  await asked;
  await page.clock.fastForward('11:00');
  await expectHeading(page, 'Thank you for waiting');
  await expect(page.getByText('was not held')).toHaveCount(0);
  letGo();
  await page.waitForURL('**/checkout/**');
});

test('tickets whose answer got lost are not said to be taken by somebody else, and can be paid for', async ({
  page,
}) => {
  await openEventSignedIn(page, await createShowOnSale());
  await expect(page.getByText('Only 20 left')).toBeVisible();
  await loseAnswerOnce(page, HOLDS);
  await pressHoldForSeat(page, 'A', 2);
  await expect(page.locator('.toast')).toContainText('We could not tell if your tickets are held');
  await expect(page.getByText('Only 19 left')).toBeVisible();
  await expect(page.getByText(/has been taken/)).toHaveCount(0);
  await expect(page.getByText(/^They stay held until /)).toBeVisible();
});

test('a found seat is marked, and a seat that somebody else takes is named', async ({ page }) => {
  const show = await createShowOnSale();
  await openEventSignedIn(page, show);
  await openSeats(page);
  await page.getByRole('button', { name: 'Find a free seat' }).click();
  const found = page
    .getByRole('gridcell', { name: /^Row A, seat \d+\b/ })
    .and(page.locator(':focus-visible'));
  await expect(found).toHaveCount(1);

  for (const seat of [1, 2, 3]) {
    await page.getByRole('gridcell', { name: new RegExp(`^Row A, seat ${seat}\\b`) }).click();
  }
  await takeSeats(show, 0, 1);
  await expect(page.getByText('Seat A1 has been taken')).toBeVisible();
  await expect(
    page.getByText(/^Your other 2 places are still picked\. Choose another one\./),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hold 2 tickets' })).toBeVisible();
});

const OPENS_LATER = '2030-01-10T06:30:00.000Z';

/** The server draws the countdown too, and time that passes before the page's code is there goes unnoticed. */
const countsDown = async (page: Page): Promise<void> => {
  const left = page.getByRole('timer');
  const drawn = await left.innerText();
  await expect(left).not.toHaveText(drawn);
};

const joinRoom = async (page: Page, show: Show): Promise<void> => {
  await openSigningIn(page, show, 'Sign in to join');
  await page.getByRole('button', { name: 'Join the waiting room' }).click();
  await expectHeading(page, 'You are in the draw');
};

test('a buyer waits in the queue, is called, buys, and has had their turn', async ({ page }) => {
  const show = await createShowOnSale({ waitingRoom: true, salesOpenAt: OPENS_LATER });
  await fakeRazorpay(page);
  // Nothing may depend on the clock of the buyer's device, which is an hour ahead
  await page.clock.install({ time: Date.now() + 3_600_000 });
  const followed: string[] = [];
  page.on(
    'request',
    (request) =>
      /\/(live|account\/(tickets|wishes))$/.test(request.url()) && followed.push(request.url()),
  );
  await joinRoom(page, show);
  expect(await loadQueueFigures(show)).toEqual({ joined: 1, waiting: 1, letIn: 0, choosing: 0 });

  await setTabHidden(page, true);
  await setSalesOpening(show, { waitingRoom: true });
  await expect.poll(async () => (await loadRoom(show)).called).toBe(1);
  await expectHeadingInTime(page, 'Your wait is over');
  await expect(page).toHaveTitle(`Your turn: ${show.name}`);
  // The API is for those inside, and the time to choose starts when the buyer looks
  expect(followed).toEqual([]);
  expect(await loadQueueFigures(show)).toEqual({ joined: 1, waiting: 0, letIn: 0, choosing: 0 });
  await setTabHidden(page, false);
  await expectHeading(page, 'It is your turn');
  await expect(page).not.toHaveTitle(/^Your turn/);
  await expect
    .poll(() => followed.map((url) => url.split('/').at(-1)).toSorted())
    .toEqual(['live', 'tickets', 'wishes']);
  expect(await loadQueueFigures(show)).toEqual({ joined: 1, waiting: 0, letIn: 1, choosing: 1 });

  await page.reload();
  await expectHeading(page, 'It is your turn');
  await buySeat(page, 'B', 4);

  await page.goto(show.path);
  await expectHeading(page, 'You have your tickets');
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  await page.getByRole('button', { name: 'Join again' }).click();
  await expectHeading(page, 'It is your turn');
});

test('a buyer who asks the waiting room too often waits a little longer, and hears of no error', async ({
  page,
}) => {
  const show = await createShowOnSale({ waitingRoom: true });
  await page.clock.install();
  const tooOften = { code: 'rate_limited', message: 'Too many requests came from your account.' };
  const joined = await refuseOnce(page, '**/rooms/*/places', 429, tooOften);
  const entered = await refuseOnce(page, '**/rooms/*/admissions', 429, tooOften);
  await openSigningIn(page, show, 'Sign in to join');
  const join = page.getByRole('button', { name: 'Join the queue' });
  await join.click();
  await expect.poll(joined).toBe(1);
  // As long as the gate may ask for
  await page.clock.fastForward(5_000); // the clock runs on by itself, so not up to the last second
  await expect(join).toBeDisabled();
  await expect(page.getByText(/not joined|Too many/)).toHaveCount(0);
  expect(joined()).toBe(1);

  await page.clock.fastForward(5_000);
  await expect.poll(joined).toBe(2);
  await expectHeadingInTime(page, 'It is your turn');
  expect(entered()).toBeGreaterThan(1);
  await expect(page.getByText(/not joined|Too many/)).toHaveCount(0);
});

test('those who wait hear at once that sales have closed, and signing out leaves nothing on the device', async ({
  page,
}) => {
  const show = await createShowOnSale({ waitingRoom: true, salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await page.goto('/explore?category=talks');
  await expect.poll(() => listKeptKeys(page)).toEqual(['kataar:explore']);
  await joinRoom(page, show);
  await expect
    .poll(() => listKeptKeys(page))
    .toEqual([`kataar:place:${show.eventId}`, 'kataar:explore']);

  // A whole crowd finds out in the same moment, and may not all ask our web server or the API
  const asked: string[] = [];
  page.on('request', (request) => !request.url().startsWith(GATE_URL) && asked.push(request.url()));
  expect((await show.organizer.post(`/v1/events/${show.eventId}/close`)).ok()).toBe(true);
  await expect.poll(async () => (await loadRoom(show)).state).toBe('closed');
  await expectHeadingInTime(page, 'Sales have closed');
  expect(asked).toEqual([]);

  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('/');
  await expect.poll(() => listKeptKeys(page)).toEqual([]);
});

test('a page that was open before sales start lets the buyer choose once they do', async ({
  page,
}) => {
  const show = await createShowOnSale({ salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await openSigningIn(page, show, 'Sign in to be ready');
  await expectHeading(page, /^Sales open /);
  await expectHeading(page, 'Places and prices');

  await setSalesOpening(show, { waitingRoom: false });
  await expectHeadingInTime(page, 'Sales are open');
  await holdSeat(page, 'A', 5);
});

test('an opening that is put off at the last moment brings the countdown back', async ({
  page,
}) => {
  const show = await createShowOnSale({ salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await setSalesOpening(show, {
    waitingRoom: false,
    at: new Date(Date.now() + 50_000).toISOString(),
  });
  await openSigningIn(page, show, 'Sign in to be ready');
  await expectHeading(page, /^Sales open /);
  await countsDown(page);

  // The page would find out by itself at its next look, a minute after it was opened
  await setSalesOpening(show, { waitingRoom: false, at: OPENS_LATER });
  await page.clock.fastForward(50_000);
  await expectHeading(page, 'Sales are open');
  await pressHoldForSeat(page, 'A', 5);
  await expectHeading(page, /^Sales open /);
  await expectHeading(page, 'Places and prices');
});

test('a passkey signs a returning buyer in without a code', async ({ page }) => {
  const show = await createShowOnSale();
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('WebAuthn.enable');
  await devtools.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(`/${show.slug}/tickets`);
  await signInWithCode(page);
  await page.waitForURL('**/tickets');
  const add = page.getByRole('button', { name: 'Add a passkey' });
  await add.click();
  await expect(add).toBeHidden();

  await page.context().clearCookies();
  await page.goto(`/${show.slug}/tickets`);
  await page.waitForURL('**/sign-in**');
  await page.getByRole('button', { name: 'Use a passkey' }).click();
  await page.waitForURL('**/tickets');
});

test('a link that points sign-in at another site is ignored', async ({ page }) => {
  const show = await createShowOnSale();
  await page.goto(`/${show.slug}/sign-in?next=https://evil.test/`);
  await signInWithCode(page);
  await page.waitForURL(`**/${show.slug}`);
});

test('signing in waits for a slow session answer, and a signed-in buyer never sees the sign-in page', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await page.route('**/v1/auth/get-session', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.continue();
  });
  await page.goto(`/${show.slug}/tickets`);
  await signInWithCode(page);
  await expect(
    page.getByRole('heading', { level: 1, name: 'No tickets from this store yet' }),
  ).toBeVisible();

  await page.goto(`/${show.slug}/sign-in?next=/${show.slug}/tickets`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'No tickets from this store yet' }),
  ).toBeVisible();
});

test('a page left open until the event is over says so, and leads on', async ({ page }) => {
  const show = await createShowOnSale();
  await openEventSignedIn(page, show);
  const twoDaysLater = async () => {
    await refuseOnce(page, '**/v1/store/*/events/*/holds', 409, {
      code: 'hold.event_started',
      message: 'This event has started',
    });
    await changeAnswer<object>(
      page,
      `**/v1/store/${show.slug}/events/${show.eventId}`,
      (event) => ({
        ...event,
        status: 'closed',
        now: '2030-01-17T14:30:00.000Z',
      }),
    );
  };
  await twoDaysLater();
  await pressHoldForSeat(page, 'B', 2);
  await expect(page.getByRole('heading', { name: 'This one is over' })).toBeVisible();
  await expect(page.getByText('It was on Tue 15 Jan 2030, at Rang Bhavan.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeHidden();
  await page.getByRole('link', { name: 'What Indie Nights has on' }).click();
  await page.waitForURL(`/${show.slug}`);

  await page.unrouteAll({ behavior: 'wait' });
  await fakeRazorpay(page);
  await page.goto(show.path);
  await buySeat(page, 'B', 2);
  await page.goto(show.path);
  await twoDaysLater();
  await pressHoldForSeat(page, 'B', 3);
  await expect(
    page.getByText('You had 1 ticket. We hope it was a good one. Your order is under My tickets.'),
  ).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'My tickets' }).click();
  await page.waitForURL('/tickets');
});

test("all of a buyer's tickets are in one place, with the next show first", async ({ page }) => {
  const show = await createShowOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'B', 5);

  await page.goto('/tickets');
  const next = page.getByRole('region', { name: 'Next up' });
  await expect(next.getByText(show.name).first()).toBeVisible();
  await next.getByRole('link', { name: 'Show code', exact: true }).click();
  await page.waitForURL(`**/${show.slug}/tickets/*`);
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();

  // Two days after the event, by the server's clock
  await page.route('**/tickets/*/codes', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), now: '2030-01-17T00:00:00.000Z' },
    });
  });
  await page.reload();
  await expect(page.getByText('This one is over. We hope it was a good one.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Entry code' })).toHaveCount(0);
});
