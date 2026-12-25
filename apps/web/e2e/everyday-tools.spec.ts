import { expect, type Page, test } from '@playwright/test';
import type { EventSetup, Json } from '@kataar/shared';
import {
  holdSeat,
  openDashboard,
  openEventSignedIn,
  openSeats,
  refuseOnce,
  type Show,
  showNewTicket,
  showOnSale,
  signInFromHere,
  signInWithCode,
  takeSeats,
} from '@e2e/support';
import { floorOnly } from '@e2e/venues';

// What a buyer needs besides buying: the calendar, a link for a friend, a list for later, and a word when places come back

const calendarLinks = (page: Page) => ({
  own: page.getByRole('link', { name: 'Add to calendar' }),
  google: page.getByRole('link', { name: 'Google Calendar (new tab)' }),
});

const club = {
  sections: [{ name: 'Floor', kind: 'general_admission', priceMinor: 99_900, capacity: 2 }],
};

/** One free ticket for all dates of a series. Answers with its page. */
const passFor = async ({ organizer, slug, eventId }: Show): Promise<string> => {
  const { venueId, ticketTypes } = (await (
    await organizer.get(`/v1/events/${eventId}`)
  ).json()) as Json<EventSetup>;
  const made = await organizer.post('/v1/events', {
    data: {
      venueId,
      name: 'Every night',
      passFor: eventId,
      startsAt: '2030-01-15T14:30:00.000Z',
      endsAt: '2030-01-22T18:30:00.000Z',
      ticketTypes: ticketTypes.map(({ id: _id, ...type }) => type),
      sectionLimits: [{ sectionId: ticketTypes[0]!.sectionIds[0], places: 40 }],
    },
  });
  expect(made.ok(), await made.text()).toBe(true);
  const { id } = (await made.json()) as { id: string };
  expect((await organizer.post(`/v1/events/${id}/publish`)).ok()).toBe(true);
  return `/${slug}/events/${id}`;
};

const getFreeTicket = async (page: Page, show: Show) => {
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toHaveAttribute(
    'href',
    /\/tickets\/./,
  );
};

test('somebody with a ticket puts the event in their own calendar, from its page and from the ticket', async ({
  page,
}) => {
  const show = await showOnSale({ free: true, city: 'Mumbai' });
  await page.goto(show.path);
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await expect(calendarLinks(page).own).toHaveCount(0);
  await getFreeTicket(page, show);

  await page.getByRole('link', { name: 'Show ticket' }).click();
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();
  await expect(calendarLinks(page).own).toHaveAttribute('href', `${show.path}/calendar.ics`);
  await page.goto(show.path);
  await expect(page.getByText('You are going')).toBeVisible();
  await expect(calendarLinks(page).own).toHaveAttribute('href', `${show.path}/calendar.ics`);
  await expect(calendarLinks(page).google).toHaveAttribute(
    'href',
    /^https:\/\/calendar\.google\.com\/.*dates=20300115T143000Z%2F20300115T143000Z/,
  );

  const file = await page.request.get(`${show.path}/calendar.ics`);
  expect(file.headers()['content-type']).toBe('text/calendar; charset=utf-8');
  const text = await file.text();
  for (const line of [
    `UID:${show.eventId}@kataar`,
    'DTSTART:20300115T143000Z',
    `SUMMARY:${show.name}`,
    'LOCATION:Rang Bhavan\\, Mumbai',
  ]) {
    expect(text).toContain(`\r\n${line}\r\n`);
  }
  expect(
    (await page.request.get(`/${show.slug}/events/${crypto.randomUUID()}/calendar.ics`)).status(),
  ).toBe(404);
});

test('a calendar is told no end that only a form has filled in, and nothing of a pass for all dates', async ({
  page,
}) => {
  const show = await showOnSale({ free: true, guessedEnd: '2030-01-15T17:30:00.000Z' });
  const text = await (await page.request.get(`${show.path}/calendar.ics`)).text();
  expect(text).toContain('\r\nDTSTART:20300115T143000Z\r\n');
  expect(text).not.toContain('DTEND');
  await getFreeTicket(page, show);
  await page.goto(show.path);
  await expect(calendarLinks(page).google).toHaveAttribute(
    'href',
    /dates=20300115T143000Z%2F20300115T143000Z/,
  );

  const series = await showOnSale({
    venue: floorOnly,
    floorPlaces: 60,
    free: true,
    moreDates: ['2030-01-22T14:30:00.000Z'],
  });
  const pass = await passFor(series);
  expect((await page.request.get(`${pass}/calendar.ics`)).status()).toBe(404);
  await page.goto(pass);
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await showNewTicket(page);
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();
  await expect(calendarLinks(page).own).toHaveCount(0);
  await page.goto(pass);
  await expect(page.getByText('You are going')).toBeVisible();
  await expect(calendarLinks(page).own).toHaveCount(0);
});

test("on a phone an event is sent on with the phone's own sheet, and closing that is no failure", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'with a mouse the link is copied');
  const show = await showOnSale({
    startsAt: '2030-01-15T14:30:00.000Z',
    moreDates: ['2030-01-22T14:30:00.000Z'],
  });
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    let answers = [
      new DOMException('closed', 'AbortError'),
      undefined,
      new DOMException('no', 'NotAllowedError'),
    ];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, 'share', {
      value: (data: unknown) => {
        shared.push(data);
        const [answer, ...later] = answers;
        answers = later;
        return answer ? Promise.reject(answer) : Promise.resolve();
      },
    });
  });
  const shared = () =>
    page.evaluate(() =>
      (window as unknown as { shared: { url: string }[] }).shared.map(
        ({ url }) => new URL(url).pathname,
      ),
    );
  await page.goto(show.path);
  const share = page.getByRole('button', { name: `Share ${show.name}` });
  await share.click();
  await expect.poll(shared).toEqual([show.path]);

  // Another date is another event, with a link of its own
  await page.getByRole('radio', { name: /^Tue 22 Jan/ }).check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await share.click();
  await expect.poll(async () => (await shared()).at(-1)).toBe(new URL(page.url()).pathname);
  expect(new URL(page.url()).pathname).not.toBe(show.path);

  await share.click();
  await expect(page.getByText('Not shared. You can copy the link instead').first()).toBeVisible();
  await expect(page.getByRole('button', { name: `Copy link: ${show.name}` })).toBeVisible();
});

test('with a mouse the link of an event is copied', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'a phone has its own sheet');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Some browsers on a computer have such a sheet too, and a link to paste is worth more there
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, 'share', {
      value: (data: unknown) => Promise.resolve(void shared.push(data)),
    });
  });
  const show = await showOnSale();
  await page.goto(show.path);
  await page.getByRole('button', { name: `Copy link: ${show.name}` }).click();
  await expect(
    page
      .getByRole('button', { name: `Copy link: ${show.name}` })
      .getByText('Copied', { exact: true }),
  ).toBeVisible();
  expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).pathname).toBe(
    show.path,
  );
  expect(await page.evaluate(() => (window as unknown as { shared: unknown[] }).shared)).toEqual(
    [],
  );
});

const saveButton = (page: Page, name: string) =>
  page.getByRole('button', { name: `Save: ${name}`, exact: true });
const savedButton = (page: Page, name: string) =>
  page.getByRole('button', { name: `Saved: ${name}. Take it off your list`, exact: true });
/** The buttons change at once. This comes when the API has said yes, so only after it may a test leave the page or end the session. */
const said = (page: Page, words: string) => expect(page.getByText(words).first()).toBeAttached();

test('pressing Save signed out asks to sign in, saves it then, and My tickets has it until it is taken off', async ({
  page,
}) => {
  const show = await showOnSale({
    startsAt: '2030-01-15T14:30:00.000Z',
    moreDates: ['2030-01-22T14:30:00.000Z'],
  });
  await page.goto(show.path);
  // The second date is the one they look at, and the one that is saved
  await page.getByRole('radio', { name: /^Tue 22 Jan/ }).check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  const second = new URL(page.url()).pathname;
  await saveButton(page, show.name).click();
  await page.waitForURL(/\/sign-in\?/);
  // What somebody saves is theirs, and an address is seen by others
  expect(page.url()).not.toMatch(/save|wish/i);
  await signInWithCode(page);
  await page.waitForURL(({ pathname }) => pathname === second);
  await expect(savedButton(page, show.name)).toBeVisible();
  await expect(page.getByText(`Saved: ${show.name}`).first()).toBeVisible();

  await page.reload();
  await expect(savedButton(page, show.name)).toBeVisible();
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  const saved = page.getByRole('region', { name: 'Saved' });
  await expect(saved.getByRole('link', { name: new RegExp(show.name) })).toHaveAttribute(
    'href',
    second,
  );

  await savedButton(page, show.name).click();
  await expect(saved).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText(`Saved again: ${show.name}`).first()).toBeVisible();
  await page.reload(); // or it would only look so
  await expect(saved.getByRole('link', { name: new RegExp(show.name) })).toBeVisible();
  await savedButton(page, show.name).click();
  await expect(saved).toHaveCount(0);
  await said(page, `Not saved any more: ${show.name}`);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  await expect(saved).toHaveCount(0);
});

test('Explore saves an event from its card without opening it, and says so when it did not work', async ({
  page,
}) => {
  const city = `Town ${crypto.randomUUID().slice(0, 8)}`;
  // Explore shows one card for events of the same name, and this test may run more than once
  const [walk, stage] = [`Lantern Walk ${city}`, `Second Stage ${city}`];
  const show = await showOnSale({
    city,
    name: walk,
    also: [{ name: stage, startsAt: '2030-02-15T14:30:00.000Z' }],
  });
  await openEventSignedIn(page, show);
  await page.goto(`/explore?${new URLSearchParams({ city })}`);
  const address = page.url();
  for (const name of [walk, stage]) {
    await saveButton(page, name).click();
    await expect(savedButton(page, name)).toBeVisible();
    await said(page, `Saved: ${name}`);
  }
  expect(page.url()).toBe(address);
  await page.getByRole('link', { name: 'See saved' }).click();
  await expect(page.getByRole('region', { name: 'Saved' }).getByRole('listitem')).toHaveCount(2);

  await page.goBack();
  await page.route('**/v1/account/saved/*', (route) => route.abort());
  await savedButton(page, walk).click();
  await expect(page.getByText('We could not tell').first()).toBeVisible();
  // It goes back to what was known last
  await expect(savedButton(page, walk)).toBeVisible();
});

test('what was pressed signed out is forgotten by going back, so nothing is saved for whoever signs in next', async ({
  page,
}) => {
  const show = await showOnSale();
  const sent: string[] = [];
  page.on(
    'request',
    (request) => request.url().includes('/account/saved/') && sent.push(request.url()),
  );
  await page.goto(show.path);
  await saveButton(page, show.name).click();
  await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
  await page.goBack();
  await expect(saveButton(page, show.name)).toBeVisible();
  await signInFromHere(page);
  await expect(saveButton(page, show.name)).toBeVisible();
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  expect(sent).toEqual([]);
});

test('taking a heart off when the session has ended takes it off after signing in, and does not save it again', async ({
  page,
}) => {
  const show = await showOnSale();
  await page.goto(show.path);
  const email = await signInFromHere(page);
  await saveButton(page, show.name).click();
  await said(page, `Saved: ${show.name}`);
  await page.context().clearCookies();
  await savedButton(page, show.name).click();
  await signInWithCode(page, email);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByText(`Not saved any more: ${show.name}`).first()).toBeVisible();
  await expect(saveButton(page, show.name)).toBeVisible();
});

test('hearts go when their owner signs out in another tab, and are not shown to the next person', async ({
  page,
  context,
}) => {
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await saveButton(page, show.name).click();
  await said(page, `Saved: ${show.name}`);

  const other = await context.newPage();
  await other.goto('/tickets');
  await other.getByRole('button', { name: 'Account' }).click();
  await other.getByRole('button', { name: 'Sign out' }).click();
  await other.waitForURL('/');
  await expect(saveButton(page, show.name)).toBeVisible();
  await signInFromHere(page);
  await expect(saveButton(page, show.name)).toBeVisible();
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Saved' })).toHaveCount(0);
});

test('whoever is refused is told why, and sees what was there before', async ({ page }) => {
  const show = await showOnSale({ venue: club });
  await openEventSignedIn(page, show);
  await refuseOnce(page, '**/v1/account/saved/*', 409, {
    code: 'wish.too_many',
    message: 'You have saved 100 events already.',
  });
  await saveButton(page, show.name).click();
  await expect(page.getByText('You have saved 100 events already.').first()).toBeVisible();
  await expect(saveButton(page, show.name)).toBeVisible();

  await sellOut(show);
  await refuseOnce(page, '**/v1/account/waits/*', 409, {
    code: 'wait.has_places',
    message: 'There are places right now.',
  });
  const tell = page.getByRole('button', { name: 'Tell me if tickets come back' });
  await tell.click();
  await expect(page.getByText('There are places right now.').first()).toBeVisible();
  await expect(tell).toBeVisible();

  // An extra: a list that does not load is no error, and pressing works all the same
  await page.route('**/v1/account/wishes', (route) => route.abort());
  await page.reload();
  await saveButton(page, show.name).click();
  await expect(savedButton(page, show.name)).toBeVisible();
});

test('taking a heart off with the keyboard leaves it at the top of the page, and nothing is wider than a small phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const show = await showOnSale({
    venue: club,
    name: 'An evening of old songs, new songs and everything between them',
  });
  await openEventSignedIn(page, show);
  await saveButton(page, show.name).click();
  await expect(savedButton(page, show.name)).toBeVisible();
  await sellOut(show);
  await page.getByRole('button', { name: 'Tell me if tickets come back' }).click();
  await said(page, `We write to you if tickets for ${show.name} come back.`);
  expect(await fits()).toBe(true);

  await page.goto('/tickets');
  await expect(page.getByRole('region', { name: 'We tell you about' })).toBeVisible();
  expect(await fits()).toBe(true);
  const saved = page.getByRole('region', { name: 'Saved' });
  await saved.getByRole('button', { name: /^Saved: / }).focus();
  await page.keyboard.press('Enter');
  await expect(saved).toHaveCount(0);
  await expect(page.locator('#main')).toBeFocused();
});

/** The organizer holds every place, or so many. Returns how they give them back. */
const sellOut = async ({ organizer, slug, eventId }: Show, quantity = 2) => {
  const { sections } = (await (
    await organizer.get(`/v1/store/${slug}/events/${eventId}`)
  ).json()) as { sections: { id: string }[] };
  const hold = await organizer.post(`/v1/events/${eventId}/holds`, {
    data: { generalAdmission: [{ sectionId: sections[0]!.id, quantity }] },
  });
  expect(hold.ok()).toBe(true);
  const { id } = (await hold.json()) as { id: string };
  return async () => expect((await organizer.delete(`/v1/holds/${id}`)).ok()).toBe(true);
};

test('one press on a sold out event has us write when tickets come back, and it stops where it began and in My tickets', async ({
  page,
  browser,
}) => {
  const show = await showOnSale({ venue: club });
  await page.goto(show.path);
  const tell = page.getByRole('button', { name: 'Tell me if tickets come back' });
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await expect(tell).toHaveCount(0);
  const giveBack = await sellOut(show);
  await tell.click();
  await page.waitForURL(/\/sign-in\?/);
  const email = await signInWithCode(page);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByText(`We write to ${email} at most once a day`)).toBeVisible();

  const desk = await browser.newPage();
  await openDashboard(desk, show, `/shows/${show.eventId}`);
  await expect(desk.getByText('Fewer than 5 people wait for places')).toBeVisible();
  // About how many, and never who
  await expect(desk.getByText(email)).toHaveCount(0);
  await desk.close();

  await page.goto('/tickets');
  const told = page.getByRole('region', { name: 'We tell you about' });
  await expect(told.getByRole('link', { name: new RegExp(show.name) })).toBeVisible();
  await told.getByRole('button', { name: `Stop telling me about ${show.name}` }).click();
  await expect(told).toHaveCount(0);
  await expect(page.getByText(`No more mails: ${show.name}`).first()).toBeVisible();

  await page.goto(show.path);
  await expect(tell).toBeVisible();
  await giveBack();
  await expect(tell).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sold out' })).toHaveCount(0);
});

test('somebody who has tickets is told so when they press it signed out, and is not on the list', async ({
  page,
}) => {
  const show = await showOnSale({ venue: club, free: true });
  await page.goto(show.path);
  const email = await signInFromHere(page);
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  await sellOut(show, 1);

  await page.context().clearCookies();
  await page.goto(show.path);
  await page.getByRole('button', { name: 'Tell me if tickets come back' }).click();
  await page.waitForURL(/\/sign-in\?/);
  await signInWithCode(page, email);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByText('You have tickets for this event already.').first()).toBeVisible();
  await expect(page.getByText('You are going')).toBeVisible();
  await page.goto('/tickets');
  await expect(page.getByRole('region', { name: 'Next up' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'We tell you about' })).toHaveCount(0);
});

test('in a sold out waiting room one press has us write, and before it nobody asks the API', async ({
  page,
}) => {
  const show = await showOnSale({ venue: club, waitingRoom: true });
  await sellOut(show);
  const asked: string[] = [];
  page.on(
    'request',
    (request) => /\/account\/(wishes|waits)/.test(request.url()) && asked.push(request.method()),
  );
  await page.goto(show.path);
  await signInFromHere(page);
  await page.getByRole('button', { name: /^Join the / }).click();
  await expect(
    page.getByRole('heading', { name: 'Every ticket is taken right now' }),
  ).toBeVisible();
  const tell = page.getByRole('button', { name: 'Tell me if tickets come back' });
  await expect(tell).toBeVisible();
  expect(asked).toEqual([]);
  await tell.click();
  await expect(page.getByRole('button', { name: 'Stop telling me' })).toBeVisible();
  await said(page, `We write to you if tickets for ${show.name} come back.`);
  expect(asked).toContain('PUT');
});

test('of several dates, only the sold out one offers to write', async ({ page }) => {
  const show = await showOnSale({ venue: club, moreDates: ['2030-01-22T14:30:00.000Z'] });
  await sellOut(show);
  await page.goto(show.path); // its card in the store leads to the date with places
  await signInFromHere(page);
  await page.getByRole('button', { name: 'Tell me if tickets come back' }).click();
  await expect(page.getByRole('button', { name: 'Stop telling me' })).toBeVisible();
  await page.getByRole('radio', { name: /^Tue 22 Jan/ }).check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(page.getByRole('button', { name: 'One more' })).toBeVisible();
  await expect(page.getByRole('button', { name: /tell/i })).toHaveCount(0);
});

test('the link in the mail stops it after a press, for whoever is not signed in', async ({
  page,
}) => {
  const code = crypto.randomUUID();
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.goto(`/tickets/stop#${code}`);
  const stop = page.getByRole('button', { name: 'Stop them' });
  await expect(stop).toBeVisible();
  // Mail programs open links by themselves, and that may stop nothing
  const sent = () => asked.filter((url) => url.endsWith('/waits/stop')).length;
  expect(sent()).toBe(0);
  await page.route('**/v1/account/waits/stop', (route) => route.abort(), { times: 1 });
  await stop.click();
  await expect(page.getByText('We could not tell if it was stopped').first()).toBeVisible();
  await stop.click();
  await expect(page.getByRole('heading', { level: 1, name: 'No more of these' })).toBeVisible();
  expect(sent()).toBe(2);
  expect(asked.filter((url) => url.includes(code))).toEqual([]);

  await page.goto('/tickets/stop');
  await stop.click();
  await expect(page.getByText('This link is not whole.')).toBeVisible();
});

/** Seat A1 and a place on the floor. */
const pick = async (page: Page) => {
  await page
    .getByRole('group', { name: 'Tickets for Floor' })
    .getByRole('button', { name: 'One more' })
    .click();
  await openSeats(page);
  await page.getByRole('gridcell', { name: /^Row A, seat 1\b/ }).click();
};

/** The same, for somebody who is signed out. */
const pickAndHold = async (page: Page) => {
  await pick(page);
  await expect(page.getByText('You sign in next.')).toBeVisible();
  await page.getByRole('button', { name: 'Hold 2 tickets' }).click();
};

test('seats and standing places are picked before signing in, and are still picked afterwards', async ({
  page,
}) => {
  const show = await showOnSale();
  await page.goto(show.path);
  await pickAndHold(page);
  await page.waitForURL(/\/sign-in\?/);
  // Which seats somebody picks is nobody else's business, and an address is seen by others
  const { searchParams } = new URL(page.url());
  expect([...searchParams]).toEqual([['next', `${show.path}#sections`]]);
  await signInWithCode(page);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByText(/^Stalls A1/)).toBeVisible();
  // Back where they were choosing, and not at the top
  await expect(page.getByRole('heading', { name: 'Choose your place' })).toBeInViewport();
  await page.getByRole('button', { name: 'Hold 2 tickets' }).click();
  await page.waitForURL('**/checkout/**');
});

test('a turn in the waiting room that still runs keeps what was picked, when the session ended and they sign in again', async ({
  page,
}) => {
  const show = await showOnSale({ waitingRoom: true });
  await page.goto(show.path);
  const email = await signInFromHere(page);
  await page.getByRole('button', { name: /^Join the / }).click();
  await expect(page.getByRole('heading', { name: 'It is your turn' })).toBeVisible();
  await pick(page);
  // The page does not know it yet, and finds out by holding
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Hold 2 tickets' }).click();
  await signInWithCode(page, email);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByRole('heading', { name: 'It is your turn' })).toBeVisible();
  await expect(page.getByText(/^Stalls A1/)).toBeVisible();
  await page.getByRole('button', { name: 'Hold 2 tickets' }).click();
  await page.waitForURL('**/checkout/**');
});

test('going back from signing in, what was picked on another date is there again once that date is looked at', async ({
  page,
}) => {
  const show = await showOnSale({ venue: club, moreDates: ['2030-01-22T14:30:00.000Z'] });
  const second = page.getByRole('radio', { name: /^Tue 22 Jan/ });
  const count = page.getByRole('button', { name: 'Hold 1 ticket' });
  await page.goto(show.path);
  await second.check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await page.getByRole('button', { name: 'One more' }).click();
  await count.click();
  await expect(page.getByRole('textbox', { name: /email/i })).toBeVisible();
  await page.goBack();
  await second.check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(count).toBeVisible();
});

test('a seat that somebody else took while they signed in is named, and the others are still picked', async ({
  page,
}) => {
  const show = await showOnSale();
  await page.goto(show.path);
  await pickAndHold(page);
  await page.waitForURL(/\/sign-in\?/);
  await takeSeats(show, 0, 1);
  await signInWithCode(page);
  await page.waitForURL(({ pathname }) => pathname === show.path);
  await expect(page.getByText('Seat A1 has been taken')).toBeVisible();
  await expect(page.getByText(/Your other place is still picked/)).toBeVisible();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
  await page.waitForURL('**/checkout/**');
});

test('somebody who holds tickets already is told at the seats, once signing in has shown it', async ({
  page,
}) => {
  const show = await showOnSale();
  await openEventSignedIn(page, show);
  await holdSeat(page, 'B', 5);
  // Signed out here, and the hold is theirs all the same
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await page.goto(show.path);
  await pickAndHold(page);
  await page.waitForURL(/\/sign-in\?/);
  await page.context().addCookies(cookies);
  await page.goto(`${show.path}#sections`);
  await expect(
    page
      .getByRole('region', { name: 'Places and prices' })
      .getByText('You already hold tickets here'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hold / })).toHaveCount(0);
});
