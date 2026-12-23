import { expect, type Page, test } from '@playwright/test';
import { buySeat, fakeRazorpay, holdSeat, pickSeat, type Show, showOnSale, signInWithCode } from '@e2e/support';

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
