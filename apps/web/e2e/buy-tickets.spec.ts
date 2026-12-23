import { expect, type Page, test } from '@playwright/test';
import { GATE_URL } from '@e2e/addresses';
import { buySeat, fakeRazorpay, holdSeat, keptKeys, lookAway, openSales, pickSeat, queueOf, roomOf, type Show, showOnSale, signInWithCode } from '@e2e/support';

/** From the store page, through sign-in, to the event with the buyer signed in. */
async function openEventSignedIn(page: Page, show: Show): Promise<void> {
  await page.goto(`/${show.slug}`);
  await page.getByRole('link', { name: new RegExp(show.name) }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in to choose' }).click();
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}`);
}

test('a buyer goes from browsing to a ticket with a changing QR code', async ({ page }) => {
  const show = await showOnSale();
  await fakeRazorpay(page, { closeFirst: true });
  await openEventSignedIn(page, show);
  await holdSeat(page, 'B', 4);
  await expect(page.getByText('₹2,500').first()).toBeVisible();

  const pay = page.getByRole('button', { name: 'Pay ₹2,500' });
  await pay.click(); // closes Razorpay's window without paying
  await expect(pay).toBeEnabled();
  await pay.click();

  await page.getByRole('link', { name: 'Show ticket' }).click();
  await expect(page.getByText(/Row B, seat 4/).first()).toBeVisible();
  const qr = page.getByRole('img', { name: 'Entry code' });
  await expect(qr).toBeVisible();
  const first = await qr.innerHTML();
  await expect.poll(() => qr.innerHTML(), { timeout: 35_000 }).not.toBe(first);
});

test('a paid order is confirmed even if the API is briefly too busy to say so', async ({ page }) => {
  const show = await showOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 3);
  const pay = page.getByRole('button', { name: 'Pay ₹2,500' });
  await expect(pay).toBeVisible();

  let refused = 0;
  await page.route('**/v1/store/*/holds/*', (route) => {
    if (refused++ > 0) return route.fallback();
    const headers = { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' };
    return route.fulfill({ status: 429, headers, json: { code: 'rate_limited', message: 'Too many requests; slow down' } });
  });
  await pay.click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  expect(refused).toBeGreaterThan(1);
});

test('seats a buyer lets go of can be held again', async ({ page }) => {
  const show = await showOnSale();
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
  await openEventSignedIn(page, await showOnSale({ free: true }));
  await holdSeat(page, 'A', 1);
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
});

test('everyone watching sees a seat go, and a second hold leads back to the first', async ({ page, browser }) => {
  const show = await showOnSale();
  const watcher = await browser.newPage();
  await watcher.goto(show.path);
  await expect(watcher.getByText('Only 20 left')).toBeVisible();

  await openEventSignedIn(page, show);
  await holdSeat(page, 'A', 7);
  await expect(watcher.getByText('Only 19 left')).toBeVisible();
  await watcher.close();

  await page.goto(show.path);
  await pickSeat(page, 'A', 8);
  await page.getByRole('link', { name: 'Finish paying' }).click();
  await page.waitForURL('**/checkout/**');
});

const OPENS_LATER = '2030-01-10T06:30:00.000Z';

const says = (page: Page, title: string | RegExp, timeout?: number) => expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout });

/**
 * Lets time pass on the page, half a minute at a time, until it says so without being loaded again. Once is not enough: what the gate
 * said may be in the browser's cache for a real second, and a page that asks the API waits a moment by chance.
 */
const saysInTime = (page: Page, title: string) =>
  expect(async () => {
    await page.clock.fastForward(32_000);
    await says(page, title, 1_500);
  }).toPass({ timeout: 20_000 });

/** Signed in, on the page of an event whose sales open later. */
async function openEarly(page: Page, show: Show, signIn: string): Promise<void> {
  await page.goto(show.path);
  await page.getByRole('link', { name: signIn }).click();
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}`);
}

async function joinRoom(page: Page, show: Show): Promise<void> {
  await openEarly(page, show, 'Sign in to join');
  await page.getByRole('button', { name: 'Join the waiting room' }).click();
  await says(page, 'You are in the draw');
}

test('a buyer waits in the queue, is called, buys, and has had their turn', async ({ page }) => {
  const show = await showOnSale({ waitingRoom: true, salesOpenAt: OPENS_LATER });
  await fakeRazorpay(page);
  // Nothing may depend on the clock of the buyer's device, which is an hour ahead
  await page.clock.install({ time: Date.now() + 3_600_000 });
  const followed: string[] = [];
  page.on('request', (request) => request.url().endsWith('/live') && followed.push(request.url()));
  await joinRoom(page, show);
  expect(await queueOf(show)).toEqual({ joined: 1, waiting: 1, letIn: 0, choosing: 0 });

  await lookAway(page, true);
  await openSales(show, { waitingRoom: true });
  await expect.poll(async () => (await roomOf(show)).called).toBe(1);
  await saysInTime(page, 'Your wait is over');
  await expect(page).toHaveTitle(`Your turn: ${show.name}`);
  // The seats are for those inside, and the time to choose starts when the buyer looks
  expect(followed).toEqual([]);
  expect(await queueOf(show)).toEqual({ joined: 1, waiting: 0, letIn: 0, choosing: 0 });
  await lookAway(page, false);
  await says(page, 'It is your turn');
  await expect(page).not.toHaveTitle(/^Your turn/);
  await expect.poll(() => followed.length).toBe(1);
  expect(await queueOf(show)).toEqual({ joined: 1, waiting: 0, letIn: 1, choosing: 1 });

  await page.reload();
  await says(page, 'It is your turn');
  await buySeat(page, 'B', 4);

  await page.goto(show.path);
  await says(page, 'Thank you for waiting');
  await page.getByRole('button', { name: 'Join again' }).click();
  await says(page, 'It is your turn');
});

test('those who wait hear at once that sales have closed, and signing out leaves nothing on the device', async ({ page }) => {
  const show = await showOnSale({ waitingRoom: true, salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await joinRoom(page, show);
  await expect.poll(() => keptKeys(page)).toEqual([`kataar:place:${show.eventId}`]);

  // A whole crowd finds out in the same moment, and may not all ask our web server or the API
  const asked: string[] = [];
  page.on('request', (request) => !request.url().startsWith(GATE_URL) && asked.push(request.url()));
  expect((await show.organizer.post(`/v1/events/${show.eventId}/close`)).ok()).toBe(true);
  await expect.poll(async () => (await roomOf(show)).state).toBe('closed');
  await saysInTime(page, 'Sales have closed');
  expect(asked).toEqual([]);

  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('/');
  expect(await keptKeys(page)).toEqual([]);
});

test('a page that was open before sales start lets the buyer choose once they do', async ({ page }) => {
  const show = await showOnSale({ salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await openEarly(page, show, 'Sign in to be ready');
  await says(page, /^Sales open /);
  await says(page, 'Places and prices');

  await openSales(show, { waitingRoom: false });
  await saysInTime(page, 'Sales are open');
  await holdSeat(page, 'A', 5);
});

test('an opening that is put off at the last moment brings the countdown back', async ({ page }) => {
  const show = await showOnSale({ salesOpenAt: OPENS_LATER });
  await page.clock.install();
  await openSales(show, { waitingRoom: false, at: new Date(Date.now() + 50_000).toISOString() });
  await openEarly(page, show, 'Sign in to be ready');
  await says(page, /^Sales open /);

  // The page would find out by itself at its next look, a minute after it was opened
  await openSales(show, { waitingRoom: false, at: OPENS_LATER });
  await page.clock.fastForward(50_000);
  await says(page, 'Sales are open');
  await pickSeat(page, 'A', 5);
  await says(page, /^Sales open /);
  await says(page, 'Places and prices');
});

test('a passkey signs a returning buyer in without a code', async ({ page }) => {
  const show = await showOnSale();
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('WebAuthn.enable');
  await devtools.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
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
  const show = await showOnSale();
  await page.goto(`/${show.slug}/sign-in?next=https://evil.test/`);
  await signInWithCode(page);
  await page.waitForURL(`**/${show.slug}`);
});

test('signing in waits for a slow session answer, and a signed-in buyer never sees the sign-in page', async ({ page }) => {
  const show = await showOnSale();
  await page.route('**/v1/auth/get-session', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.continue();
  });
  await page.goto(`/${show.slug}/tickets`);
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();

  await page.goto(`/${show.slug}/sign-in?next=/${show.slug}/tickets`);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
});

test('all of a buyer\'s tickets are in one place, with the next show first', async ({ page }) => {
  const show = await showOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'B', 5);

  await page.goto('/tickets');
  const next = page.getByRole('region', { name: 'Next up' });
  await expect(next.getByText(show.name).first()).toBeVisible();
  await next.getByRole('link', { name: 'Show code', exact: true }).click();
  await page.waitForURL(`**/${show.slug}/tickets/*`);
  await expect(page.getByRole('img', { name: 'Entry code' })).toBeVisible();
});
