import { expect, type Locator, type Page, test } from '@playwright/test';
import { API_URL } from '@e2e/addresses';
import {
  buySeat,
  waitUntilInteractive,
  fakeRazorpay,
  holdBackRequests,
  holdBackScripts,
  holdSeat,
  readLatestMail,
  findLink,
  openEventSignedIn,
  openSeats,
  pressHoldForSeat,
  changeTitleWord,
  createShowOnSale,
  signInWithCode,
  signUp,
  uniqueEmail,
  loseAnswerOnce,
} from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

const PASSWORD = 'browser-test-password';
const typeInto = async (form: Locator) => {
  for (const field of await form.locator('input').all()) {
    await field.fill(
      (await field.getAttribute('type')) === 'email' ? 'someone@example.com' : PASSWORD,
    );
  }
  await form.locator('input').last().press('Enter');
};
const says = (page: Page, words: string | RegExp) => expect(page.getByText(words)).toBeVisible();

for (const path of ['/login', '/signup', '/sign-in', '/reset-password?token=made-up']) {
  test(`what is typed at ${path} before the code is there goes nowhere`, async ({ page }) => {
    const release = await holdBackScripts(page);
    await page.goto(path, { waitUntil: 'commit' });
    const form = page.locator('form').first();
    await expect(form).toBeVisible();
    const sent: string[] = [];
    page.on(
      'request',
      (request) =>
        (request.isNavigationRequest() || request.method() === 'POST') && sent.push(request.url()),
    );
    await page.evaluate(() =>
      addEventListener('submit', ({ defaultPrevented }) =>
        document.body.setAttribute('data-kept', String(defaultPrevented)),
      ),
    );
    await typeInto(form);
    await expect(page.locator('body')).toHaveAttribute('data-kept', 'true');
    // Nor later: whoever pressed may think differently by then
    release();
    await waitUntilInteractive(form);
    expect(sent).toEqual([]);
    await page.unrouteAll({ behavior: 'wait' }); // code still on its way would fail with the page gone
  });
}

test.describe('in a browser that runs no code of ours', () => {
  test.use({ javaScriptEnabled: false });
  for (const path of ['/login', '/reset-password?token=made-up']) {
    test(`a password typed at ${path} does not get into the address`, async ({ page }) => {
      await page.goto(path);
      const sent = page.waitForRequest((request) => request.isNavigationRequest());
      await typeInto(page.locator('form').first());
      expect((await sent).url()).not.toContain(PASSWORD);
      expect(page.url()).not.toContain(PASSWORD);
    });
  }
});

test('without a connection a buyer stays with their tickets, and can try again', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await page.goto('/tickets');
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();

  await page.route(`${API_URL}/**`, (route) => route.abort());
  for (const [path, empty] of [
    ['/tickets', 'No tickets yet'],
    [`/${show.slug}/tickets`, 'No tickets from this store yet'],
  ] as const) {
    await page.goto(path);
    const tryAgain = page.getByRole('button', { name: 'Try again' });
    await expect(tryAgain).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.unroute(`${API_URL}/**`);
    await tryAgain.click();
    await expect(page.getByRole('heading', { level: 1, name: empty })).toBeVisible();
    await page.route(`${API_URL}/**`, (route) => route.abort());
  }
});

test('a part that failed shows that it tries again, and does so by itself when the connection is back', async ({
  page,
}) => {
  await page.goto('/tickets');
  await signInWithCode(page);
  const empty = page.getByRole('heading', { level: 1, name: 'No tickets yet' });
  await expect(empty).toBeVisible();

  await page.route('**/v1/account/tickets', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'We could not reach Kataar',
  );
  await page.unroute('**/v1/account/tickets');
  const release = await holdBackRequests(page, '**/v1/account/tickets');
  await page.getByRole('button', { name: 'Try again' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Trying again' })).toBeFocused();
  release();
  await expect(empty).toBeVisible();
  // The button is gone, and the keyboard goes on from the top of the page
  await expect(page.locator('#main')).toBeFocused();

  await page.unroute('**/v1/account/tickets');
  await page.route('**/v1/account/tickets', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await page.unroute('**/v1/account/tickets');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(empty).toBeVisible();
});

test('somebody who has only been to events before is not told that they never had a ticket', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'A', 1);
  await page.route('**/v1/account/tickets', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), now: '2031-01-01T00:00:00.000Z' },
    });
  });
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'Nothing coming up' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Been and gone' })).toBeVisible();
});

const firstRow = (page: Page) =>
  page
    .locator('[id^=section-]')
    .first()
    .evaluate((row) => Math.round(row.getBoundingClientRect().top + window.scrollY));

test.describe('an event whose seat map is slow', () => {
  const SEAT_MAP = '**/v1/store/*/events/*/seatmap';

  test('keeps its place, and seats can be looked at before the map is here', async ({ page }) => {
    const show = await createShowOnSale({ venue: theatreWithMap });
    await openEventSignedIn(page, show);
    const release = await holdBackRequests(page, SEAT_MAP);
    await page.reload();
    const pick = page.getByRole('button', { name: 'Pick seats in Stalls' });
    await expect(pick).toBeVisible();
    const before = await firstRow(page);

    await pick.click();
    const seats = page.getByRole('dialog', { name: 'Stalls' });
    await expect(seats.getByText('Getting the seats')).toBeAttached();
    release();
    await expect(seats.getByRole('gridcell', { name: 'Row A, seat 1', exact: true })).toBeVisible();
    await seats.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('canvas')).toBeVisible();
    await says(page, 'Only 20 left');
    expect(await firstRow(page)).toBe(before);
  });

  test('stays where a buyer back from signing in has scrolled to, when its code comes', async ({
    page,
  }) => {
    const show = await createShowOnSale({ venue: theatreWithMap });
    const release = await holdBackScripts(page);
    await page.goto(`${show.path}#sections`, { waitUntil: 'commit' });
    const where = () => page.evaluate(() => Math.round(window.scrollY));
    await expect.poll(where).toBeGreaterThan(0); // the browser itself goes to the seats
    const seats = await where();
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 150);
    await expect.poll(where).toBe(seats + 150);
    release();
    await expect(page.locator('canvas')).toBeVisible();
    expect(await where()).toBe(seats + 150);
  });

  test('opens the seats that were pressed before the page could answer', async ({ page }) => {
    const show = await createShowOnSale();
    await openEventSignedIn(page, show);
    const release = await holdBackScripts(page);
    await page.reload({ waitUntil: 'commit' });
    await page.getByRole('button', { name: 'Pick seats in Stalls' }).click();
    release();
    await expect(
      page
        .getByRole('dialog', { name: 'Stalls' })
        .getByRole('gridcell', { name: 'Row A, seat 1', exact: true }),
    ).toBeVisible();
  });

  test('does not wait for a map that an older copy of the seats does not have', async ({
    page,
  }) => {
    const show = await createShowOnSale({ venue: theatreWithMap });
    await page.route(SEAT_MAP, async (route) => {
      const answer = await route.fetch();
      const { sections, ...rest } = (await answer.json()) as { sections: object[] };
      await route.fulfill({
        response: answer,
        json: { ...rest, sections: sections.map((section) => ({ ...section, placement: null })) },
      });
    });
    await page.goto(show.path);
    await says(page, 'Only 20 left');
    await expect(page.getByText('Getting the map')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Stalls' })).toBeVisible();
  });

  test('says so when the map does not come, and still sells from the list', async ({ page }) => {
    const show = await createShowOnSale({ venue: theatreWithMap });
    await openEventSignedIn(page, show);
    await page.route(SEAT_MAP, (route) => route.abort());
    await page.reload();
    await says(page, 'The map did not load. You can still choose from the list.');
    await openSeats(page);
    const seats = page.getByRole('dialog', { name: 'Stalls' });
    await expect(seats.getByRole('alert')).toContainText('The seats did not load');
    await page.unroute(SEAT_MAP);
    await seats.getByRole('button', { name: 'Try again' }).click();
    await expect(seats.getByRole('gridcell', { name: 'Row A, seat 1', exact: true })).toBeVisible();
    await seats.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('canvas')).toBeVisible();
  });
});

test('a store that does not exist says so, under a title', async ({ page }) => {
  await page.goto('/no-such-store');
  await expect(
    page.getByRole('heading', { level: 1, name: 'We could not find this page' }),
  ).toBeVisible();
  await expect(page).toHaveTitle('Not found | Kataar');
});

test('nobody is asked to sign in before it is known who they are', async ({ page }) => {
  const show = await createShowOnSale();
  const release = await holdBackRequests(page, '**/v1/auth/get-session');
  await page.goto(show.path);
  await expect(page.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
  await says(page, 'Only 20 left');
  await expect(page.getByRole('link', { name: /Sign in/ })).toHaveCount(0);
  release();
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
});

test('somebody of whom it is not known who they are can choose, and is asked to sign in when they hold seats', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await page.route('**/v1/auth/get-session', (route) => route.abort());
  await page.goto(show.path);
  await pressHoldForSeat(page, 'A', 1);
  await page.waitForURL('**/sign-in**');
});

/** The server takes its time over pages. What the browser fetched in advance is there. */
const slowPages = async (page: Page, url: RegExp) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(url, async (route) => {
    const headers = route.request().headers();
    if (!headers['next-router-prefetch'] && !headers['next-router-segment-prefetch']) {
      await promise;
    }
    await route.continue();
  });
  return resolve;
};

test('pressing an event shows its poster at once', async ({ page }) => {
  const show = await createShowOnSale();
  await page.goto(`/${show.slug}`, { waitUntil: 'networkidle' });
  const release = await slowPages(page, new RegExp(`${show.path}\\?`));
  await page
    .getByRole('link', { name: new RegExp(show.name) })
    .first()
    .click();
  await expect(page.getByText('Loading the event')).toBeAttached();
  await says(page, 'Venue');
  await expect(page.locator('.poster svg').first()).toBeAttached();
  release();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
});

test('a pressed link answers until the next page is there, and not for a filter', async ({
  page,
}) => {
  const show = await createShowOnSale();
  await page.goto(show.path, { waitUntil: 'networkidle' });
  let release = await slowPages(page, new RegExp(`/${show.slug}\\?`));
  const store = page.getByRole('link', { name: 'See everything they sell' });
  await store.click();
  await expect(store).toHaveAttribute('data-going');
  await expect(page.getByText('Opening the page')).toBeAttached();
  release();
  await page.waitForURL(`/${show.slug}`);
  await expect(page.getByText('Opening the page')).toHaveCount(0);

  await page.goto('/explore', { waitUntil: 'networkidle' });
  release = await slowPages(page, /\/explore[?/]/);
  await changeTitleWord(page, 'any day', 'Next weekend');
  await says(page, 'Looking');
  await expect(page.getByText('Opening the page')).toHaveCount(0);
  await changeTitleWord(page, 'across India', 'Kohima', 'kohi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Next weekend in Kohima, all events',
  );
  release();
});

test('Explore opens with its search and filters, and a filter never brings blank cards back', async ({
  page,
}) => {
  const { name, slug } = await createShowOnSale({ name: 'Raga at Dusk', city: 'Kohima' });
  await page.goto(`/${slug}`, { waitUntil: 'networkidle' });
  let release = await slowPages(page, /\/explore[?/]/);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Explore' })
    .click();
  await expect(page.getByText('Loading events')).toBeAttached();
  // To be seen, but not to be typed into: the page that comes would lose it
  const waiting = page.locator('[inert]').getByPlaceholder('Artist, event or place');
  await expect(waiting).toBeVisible();
  release();
  await expect(page.getByText('Loading events')).toHaveCount(0);
  await expect(waiting).toHaveCount(0);

  await page.unrouteAll();
  release = await slowPages(page, /\/explore[?/]/);
  await changeTitleWord(page, 'across India', 'Kohima', 'kohi');
  await says(page, 'Looking');
  await expect(page.getByText('Loading events')).toHaveCount(0);
  await expect(page.locator('.explore-results li').first()).toBeVisible();
  release();
  await expect(
    page
      .locator('.explore-results')
      .getByRole('link', { name: new RegExp(name) })
      .first(),
  ).toBeVisible();
});

test('no to an invitation is asked about first, because it cannot be taken back', async ({
  page,
}) => {
  const { organizer } = await createShowOnSale();
  const email = uniqueEmail('invited');
  expect(
    (
      await organizer.post('/v1/auth/organization/invite-member', {
        data: { email, role: 'gate_staff' },
      })
    ).ok(),
  ).toBe(true);
  await page.goto(findLink(await readLatestMail(email, 'on Kataar')));
  await page.getByRole('link', { name: 'Create an account' }).click();
  // Too many requests is no answer about the invitation
  await page.route(
    '**/organization/get-invitation**',
    (route) => route.fulfill({ status: 429, json: { message: 'Too many requests' } }),
    { times: 1 },
  );
  await signUp(page, email, 'Farah Khan');
  await page.getByRole('button', { name: 'Try again' }).click();

  const decline = page.getByRole('button', { name: 'Decline' });
  await decline.click();
  const question = page.getByRole('alertdialog', { name: 'Decline this invitation?' });
  await question.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('button', { name: 'Join' })).toBeVisible();
  await decline.click();
  await question.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'You said no' })).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'This invitation no longer works' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use another account' })).toHaveCount(0);
});

test('an invitation for somebody else offers to change accounts', async ({ page }) => {
  const { organizer } = await createShowOnSale();
  const email = uniqueEmail('invited');
  expect(
    (
      await organizer.post('/v1/auth/organization/invite-member', {
        data: { email, role: 'gate_staff' },
      })
    ).ok(),
  ).toBe(true);
  await page.goto('/tickets');
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  await page.goto(findLink(await readLatestMail(email, 'on Kataar')));
  await expect(
    page.getByRole('heading', { level: 1, name: 'This invitation is for someone else' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Use another account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'You are invited' })).toBeVisible();
});

test('a wait that takes long says so', async ({ page }) => {
  await page.goto('/tickets');
  await signInWithCode(page);
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
  await page.clock.install();
  const release = await holdBackRequests(page, '**/v1/account/tickets');
  await page.reload();
  await expect(page.getByText('Loading your tickets')).toBeAttached();
  await expect(page.getByText(/^Still getting/)).toHaveCount(0);
  await page.clock.fastForward(8_000);
  await says(page, /^Still getting your tickets/);
  release();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();
});

test.describe('at the checkout', () => {
  const HOLD = '**/v1/store/*/holds/*';
  const CHECKOUT = `${HOLD}/checkout`;

  test('a lost connection is said out loud, and the page goes on by itself', async ({ page }) => {
    const show = await createShowOnSale();
    await page.clock.install();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'A', 4);
    await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();

    await page.route(HOLD, (route) => route.abort());
    await expect(async () => {
      await page.clock.fastForward(15_000);
      await expect(page.getByText('No connection right now')).toBeVisible({ timeout: 500 });
    }).toPass();
    await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
    await page.reload();
    await says(page, 'We cannot reach Kataar right now');
    await page.unroute(HOLD);
    await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
  });

  test('a payment window that does not open charges nothing, and says so', async ({ page }) => {
    const show = await createShowOnSale();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'A', 5);
    const script = 'https://checkout.razorpay.com/v1/checkout.js';
    await page.route(script, (route) => route.abort());
    await page.getByRole('button', { name: /^Pay / }).click();
    await says(page, 'The payment window did not open');
    await says(page, /^Nothing was charged, and your tickets are still held\./);
    await page.unroute(script);
    await fakeRazorpay(page);
    await page.getByRole('button', { name: /^Pay / }).click();
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('somebody who has paid is not asked to pay again while it is being confirmed', async ({
    page,
  }) => {
    const show = await createShowOnSale();
    const razorpay = await fakeRazorpay(page, { confirms: 'later' });
    await page.clock.install();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'A', 6);
    await page.getByRole('button', { name: /^Pay / }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Confirming your payment' }),
    ).toBeVisible();
    await says(page, /Do not pay again/);
    await expect(page.getByRole('button', { name: /pay/i })).toHaveCount(0);
    // Whoever waits for something loads the page again
    await page.reload();
    await says(page, /Do not pay again/);
    await expect(page.getByRole('button', { name: /pay/i })).toHaveCount(0);
    await page.clock.fastForward(31_000);
    await says(page, /Still waiting for Razorpay/);
    await razorpay.confirmPayment();
    await page.clock.fastForward(3_000);
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('money that left the account before the window was closed still brings the tickets', async ({
    page,
  }) => {
    const razorpay = await fakeRazorpay(page, { closeFirst: true });
    await page.clock.install();
    await openEventSignedIn(page, await createShowOnSale());
    await holdSeat(page, 'A', 7);
    await page.getByRole('button', { name: /^Pay / }).click();
    await says(page, /^The payment window is closed\./);
    await razorpay.confirmPayment();
    await page.clock.fastForward(16_000);
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('whoever may have paid already is not told that nothing was charged', async ({ page }) => {
    await fakeRazorpay(page, { closeFirst: true });
    await openEventSignedIn(page, await createShowOnSale());
    await holdSeat(page, 'A', 8);
    const pay = page.getByRole('button', { name: /^Pay / });
    await pay.click();
    await says(page, /^The payment window is closed\./);
    await page.locator('.toast').getByRole('button', { name: 'Close' }).click();

    await loseAnswerOnce(page, CHECKOUT);
    await pay.click();
    await expect(page.locator('.toast')).toContainText('No payment has reached us');
    await says(page, /do not pay again/);
    await expect(page.getByText(/Nothing was charged/)).toHaveCount(0);
  });

  test('a payment that did not start because the answer got lost can be started again', async ({
    page,
  }) => {
    await fakeRazorpay(page);
    await openEventSignedIn(page, await createShowOnSale());
    await holdSeat(page, 'A', 9);
    await loseAnswerOnce(page, CHECKOUT);
    const pay = page.getByRole('button', { name: /^Pay / });
    await pay.click();
    await says(page, 'The payment window did not open');
    await pay.click();
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('free tickets whose answer got lost show up by themselves', async ({ page }) => {
    await openEventSignedIn(page, await createShowOnSale({ free: true }));
    await holdSeat(page, 'A', 1);
    await loseAnswerOnce(page, '**/v1/store/*/holds/*/claim');
    await page.getByRole('button', { name: 'Get tickets' }).click();
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('free tickets that are theirs are not called missing when the page cannot look at once', async ({
    page,
  }) => {
    await openEventSignedIn(page, await createShowOnSale({ free: true }));
    await holdSeat(page, 'A', 1);
    const getTickets = page.getByRole('button', { name: 'Get tickets' });
    await expect(getTickets).toBeVisible();
    let looks = 0;
    await page.route(HOLD, (route) => {
      looks++;
      return route.abort();
    });
    await getTickets.click();
    await expect.poll(() => looks).toBeGreaterThan(2);
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.unroute(HOLD);
    await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  });

  test('the seats, the way out and what happened are on the screen at every step, on a phone too', async ({
    page,
  }) => {
    const show = await createShowOnSale();
    await fakeRazorpay(page, { closeFirst: true });
    await openEventSignedIn(page, show);
    await holdSeat(page, 'B', 7);
    await expect(
      page
        .getByText(/^(Stalls B7|Row B, seat 7)$/)
        .filter({ visible: true })
        .first(),
    ).toBeInViewport({ ratio: 1 });

    await page.getByRole('button', { name: /^Pay / }).click(); // closes Razorpay's window without paying
    await says(
      page,
      /^The payment window is closed\. If money left your account, wait here and do not pay again\./,
    );
    await says(page, /You have started to pay, so these tickets stay held until the time runs out/);
    await expect(page.getByRole('button', { name: 'Let these tickets go' })).toHaveCount(0);
    await page.reload();
    await says(page, /You have started to pay/);
    await expect(page.getByRole('button', { name: 'Let these tickets go' })).toHaveCount(0);

    await page.getByRole('button', { name: /^Pay / }).click(); // closes it again, because the page is a new one
    await says(page, /The payment window is closed/);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole('button', { name: /^Pay / }).click();
    const news = page.getByRole('heading', { level: 1, name: 'You are in' });
    await expect(news).toBeInViewport({ ratio: 1 });
    await expect(news).toBeFocused();
  });

  test('somebody who was signed out in another tab can sign in again and go on paying', async ({
    page,
  }) => {
    const show = await createShowOnSale();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'B', 1);
    await expect(page.locator('.toast')).toContainText(/^1 ticket held for you until /);
    await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
    const cookies = await page.context().cookies();
    await page.context().clearCookies();
    await page.getByRole('button', { name: /^Pay / }).click();
    await says(page, 'You have been signed out');
    await expect(page.locator('.toast')).toContainText(
      'The payment did not open. Nothing was charged.',
    );
    const way = page.getByRole('main').getByRole('link', { name: 'Sign in' });
    await expect(way).toHaveAttribute(
      'href',
      `/${show.slug}/sign-in?next=${encodeURIComponent(new URL(page.url()).pathname)}`,
    );
    // As the sign-in page leaves it. Signing in itself has its own tests
    await page.context().addCookies(cookies);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Pay / })).toBeVisible();
  });

  test('letting tickets go is said on the page it leads to', async ({ page }) => {
    const show = await createShowOnSale();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'B', 3);
    await page.getByRole('button', { name: 'Let these tickets go' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Let them go' }).click();
    await page.waitForURL(({ pathname }) => pathname === show.path);
    await expect(page.locator('.toast')).toContainText('You let 1 ticket go. It is back on sale.');
  });

  test('an order that the organizer refunded does not say that its tickets are ready', async ({
    page,
  }) => {
    const show = await createShowOnSale();
    await fakeRazorpay(page);
    await openEventSignedIn(page, show);
    const paid = page.waitForResponse(/\/checkouts\/[^/]+$/);
    await buySeat(page, 'B', 8);
    const { id } = (await (await paid).json()) as { id: string };
    expect((await show.organizer.post(`/v1/checkouts/${id}/refund`)).ok()).toBe(true);
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'This order was refunded' }),
    ).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'My tickets' }).click();
    await expect(page.getByRole('heading', { name: 'Money coming back' })).toBeVisible();
  });

  test('a page that breaks does not say that the held tickets are safe', async ({ page }) => {
    const show = await createShowOnSale();
    await openEventSignedIn(page, show);
    await holdSeat(page, 'A', 9);
    // An answer this page cannot draw
    await page.route(HOLD, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), seats: null } });
    });
    await page.reload();
    await says(page, /If you are holding tickets, their clock keeps running/);
  });
});
