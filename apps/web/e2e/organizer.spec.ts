import { expect, test, type Browser, type Page } from '@playwright/test';
import { API_URL, WEB_URL } from '@e2e/addresses';
import {
  buySeat,
  choose,
  chooseDay,
  fakeRazorpay,
  fillWhenReady,
  holdBack,
  holdSeat,
  lastMailTo,
  linkIn,
  listNamed,
  moveFingers,
  openDashboard,
  openEventSignedIn,
  pickSeat,
  pictureOf,
  popupOpened,
  showOnSale,
  signInFromHere,
  signUp,
  typeMailedCode,
  uniqueEmail,
} from '@e2e/support';
import { theatreWithMap } from '@e2e/venues';

const PASSWORD = 'browser-test-password';

const logIn = async (page: Page, email: string, password = PASSWORD) => {
  await fillWhenReady(page.getByRole('textbox', { name: 'Email' }), email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
};

const logOut = async (page: Page) => {
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/');
  // Said before the page was left, and read on the next one
  await expect(page.locator('.toast')).toContainText('You are logged out');
  await page.goto('/login');
};

/** Follows the link in the password mail that was just asked for. */
const choosePassword = async (page: Page, email: string, password: string) => {
  await expect.poll(() => lastMailTo(email, 'new Kataar password')).toContain('/reset-password');
  await page.goto(linkIn(await lastMailTo(email, 'new Kataar password')));
  await fillWhenReady(page.getByLabel('New password'), password);
  await page.getByRole('button', { name: 'Save it' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/login');
};

/** From someone who signs in with codes to someone who has a password, logged in with it. */
const addPassword = async (page: Page, email: string) => {
  await page.goto('/dashboard/settings/security');
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await choosePassword(page, email, PASSWORD);
  await logIn(page, email);
  await expect(page).toHaveURL('/dashboard');
};

/** A new organizer, looking at their dashboard. */
const openStore = async (page: Page) => {
  const email = uniqueEmail('owner');
  const slug = `the-back-room-${email.split(/[-@]/)[1]}`;
  await page.goto('/signup');
  await signUp(page, email, 'Asha Rao');
  await expect(page).toHaveURL('/welcome');
  await page.getByRole('textbox', { name: 'Organization name' }).fill('The Back Room');
  await expect(page.getByRole('textbox', { name: 'Store address' })).toHaveValue('the-back-room');
  await page.getByRole('textbox', { name: 'Store address' }).fill('dashboard');
  await expect(page.getByRole('button', { name: 'Open the store' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Store address' }).fill(slug);
  await page.getByRole('button', { name: 'Open the store' }).click();
  await expect(page).toHaveURL('/dashboard');
  return { email, slug };
};

/** Someone the organizer invites, in a browser of their own. */
const inviteAndJoin = async (page: Page, browser: Browser, role: string, name: string) => {
  const email = uniqueEmail('member');
  await page.getByRole('link', { name: 'Team', exact: true }).click();
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await choose(page, 'Role', role);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('heading', { name: 'Invited' })).toBeVisible();

  const theirs = await (await browser.newContext()).newPage();
  await expect.poll(() => lastMailTo(email, 'on Kataar')).toContain('/invitations/');
  await theirs.goto(linkIn(await lastMailTo(email, 'on Kataar')));
  await theirs.getByRole('link', { name: 'Create an account' }).click();
  await signUp(theirs, email, name);
  await expect(theirs.getByText(role, { exact: true })).toBeVisible();
  await theirs.getByRole('button', { name: 'Join' }).click();
  await expect(theirs).toHaveURL('/dashboard');
  return theirs;
};

test('a new organizer signs up, names the store and lands on a dashboard', async ({ page }) => {
  const { slug } = await openStore(page);
  await expect(page.getByRole('link', { name: 'The Back Room' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'No events yet' })).toBeVisible();
  await expect(page.getByText('They stand up as you sell them.', { exact: false })).toBeVisible();
  // Panels with nothing to say yet stay away
  await expect(page.getByRole('heading', { name: 'Latest orders' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open store' }).click();
  await expect(page).toHaveURL(`/${slug}`);
});

test('an invited person joins, and sees only what their role allows', async ({ page, browser }) => {
  await openStore(page);
  const gate = await inviteAndJoin(page, browser, 'Gate staff', 'Farah Khan');
  await expect(gate.getByRole('heading', { level: 1, name: 'No events yet' })).toBeVisible();
  await expect(gate.getByRole('link', { name: 'Team', exact: true })).toHaveCount(0);
  await gate.goto('/dashboard/team');
  await expect(gate.getByText('Your role cannot see the team')).toBeVisible();
  const { stage, sections } = theatreWithMap;
  const venue = {
    name: 'Rang Bhavan',
    timezone: 'Asia/Kolkata',
    stage,
    sections: sections.map(({ priceMinor: _price, ...section }) => section),
  };
  expect(
    (
      await page.request.post(`${API_URL}/v1/venues`, { data: venue, headers: { origin: WEB_URL } })
    ).status(),
  ).toBe(201);
  await gate.goto('/dashboard/shows/venues');
  await gate.getByRole('link', { name: 'Open Rang Bhavan' }).click();
  await expect(
    gate.getByRole('img', { name: 'Map of the venue' }).getByText('Stalls'),
  ).toBeVisible();
  await expect(gate.getByRole('button', { name: 'Save map' })).toHaveCount(0);
  await gate.getByRole('link', { name: 'All venues' }).click();
  await expect(gate.getByRole('link', { name: 'Add a venue' })).toHaveCount(0);
  await gate.goto('/dashboard/settings/organization');
  await expect(gate.getByRole('textbox', { name: 'Name' })).toHaveCount(0);

  // A change of role counts from the next page they open, and being removed ends it.
  await page.reload();
  const makeAdmin = async () => {
    await choose(page, 'Role of Farah Khan', 'Admin');
    await page.getByRole('button', { name: 'Change the role of Farah Khan' }).click();
    await expect(page.locator('.toast')).toContainText('Role changed to Admin: Farah Khan');
  };
  await makeAdmin();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.toast')).toContainText('Role changed back to Gate staff: Farah Khan');
  await expect(listNamed(page, 'Role of Farah Khan')).toContainText('Gate staff');
  await makeAdmin();
  await gate.goto('/dashboard/team');
  await expect(gate.getByRole('button', { name: 'Send invitation' })).toBeVisible();

  await page.getByRole('button', { name: 'Remove Farah Khan' }).click();
  await page
    .getByRole('alertdialog', { name: 'Remove Farah Khan?' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect(page.locator('.toast')).toContainText('Removed from the team: Farah Khan');
  await gate.goto('/dashboard');
  await expect(gate).toHaveURL('/welcome');

  // The second time is refused, and the page says why
  const email = uniqueEmail('twice');
  for (const outcome of [`Invited: ${email}`, `Not invited: ${email}`]) {
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.locator('.toast')).toContainText(outcome);
  }
  await expect(
    page.getByText(`${email} is already invited. Use "Send again" in the list.`),
  ).toBeVisible();
});

test('a password is added, forgotten and replaced, and the old one stops working', async ({
  page,
}) => {
  const { email } = await openStore(page);
  await addPassword(page, email);
  await logOut(page);
  await page.getByRole('link', { name: 'Forgot it' }).click();
  await expect(page).toHaveURL('/forgot-password');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeFocused();
  await choosePassword(page, email, 'another-long-password');
  await logIn(page, email);
  await expect(page.getByRole('alert').filter({ hasText: 'do not match' })).toBeVisible();
  await logIn(page, email, 'another-long-password');
  await expect(page).toHaveURL('/dashboard');
});

test('someone in two organizations switches between them', async ({ page }) => {
  await openStore(page);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('link', { name: 'Add an organization' }).click();
  await page.getByRole('textbox', { name: 'Organization name' }).fill('Second Stage');
  await page
    .getByRole('textbox', { name: 'Store address' })
    .fill(`second-${uniqueEmail('x').slice(2, 10)}`);
  await page.getByRole('button', { name: 'Open the store' }).click();
  await expect(page.getByRole('link', { name: 'Second Stage' })).toBeVisible();
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('button', { name: 'Switch to The Back Room' }).click();
  await expect(page.getByRole('link', { name: 'The Back Room' })).toBeVisible();
});

test('of the ways to log in only the pressed one is busy', async ({ page }) => {
  await page.goto('/login');
  await fillWhenReady(page.getByRole('textbox', { name: 'Email' }), uniqueEmail('slow'));
  const sendCode = await holdBack(page, '**/send-verification-otp');
  const code = page.getByRole('button', { name: 'Email me a code' });
  await code.click();
  await expect(code).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Log in' })).not.toHaveAttribute('aria-busy');
  sendCode();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
});

test('the account menu shows which button is busy, until the next page is there', async ({
  page,
}) => {
  await openStore(page);
  const second = { name: 'Second Stage', slug: uniqueEmail('second').split('@')[0] };
  expect(
    (
      await page.request.post(`${API_URL}/v1/auth/organization/create`, {
        data: second,
        headers: { origin: WEB_URL },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Your account' }).click();
  const answer = await holdBack(page, '**/set-active');
  const nextPage = page.waitForRequest(`${WEB_URL}/dashboard`);
  // The next page never comes. One that is only late would keep Playwright from looking at this one
  await page.route(`${WEB_URL}/dashboard`, (route) => route.fulfill({ status: 204 }), { times: 1 });
  const change = page.getByRole('button', { name: 'Switch to The Back Room' });
  await change.click();
  await expect(change).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Log out' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Log out' })).not.toHaveAttribute('aria-busy');
  answer();
  await nextPage;
  await expect(page.locator('.toast')).toContainText('You are now in The Back Room');
  await expect(change).toHaveAttribute('aria-busy', 'true');
  await expect(change).toBeDisabled();

  // Playwright's Chrome keeps no page for Back, so this one is only told that it came back
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await change.click();
  await expect(page.getByRole('link', { name: 'The Back Room' })).toBeVisible();
});

test('settings change what they say they change', async ({ page }) => {
  const { email } = await openStore(page);
  await addPassword(page, email);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Asha R');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toContainText('Saved: your name');

  await page.getByRole('link', { name: 'Preferences' }).click();
  await choose(page, 'Theme', 'Dark');
  await choose(page, 'Clock', '19:30');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toContainText('Saved: your preferences');
  await page.reload();
  await expect(page.locator('[data-theme]')).toHaveCSS('background-color', 'rgb(10, 9, 11)');
  await expect(page.getByText(/It is .* \d\d:\d\d for you/)).toBeVisible();

  await page.getByRole('link', { name: 'Security' }).click();
  await expect(page.getByText('This device', { exact: true })).toBeVisible();
  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password').fill('another-long-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('That is not your current password.')).toBeVisible();
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.locator('.toast')).toContainText(
    'Password changed. Other devices are logged out.',
  );

  await page.getByRole('link', { name: 'Organization' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('The Front Room');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('link', { name: 'The Front Room' })).toBeVisible();
  await page.getByRole('button', { name: 'Your account' }).click();
  await expect(page.getByText('Asha R', { exact: true })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
});

test('a passkey logs an organizer in', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await openStore(page);
  await page.goto('/dashboard/settings/security');
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByRole('button', { name: /^Remove/ })).toBeVisible();
  await logOut(page);
  await page.getByRole('button', { name: 'Use a passkey' }).click();
  await expect(page).toHaveURL('/dashboard');
});

test('the dashboard lists events on sale, and is closed to strangers', async ({ page }) => {
  const { email, name } = await showOnSale();
  await page.goto('/dashboard/settings');
  await expect(page).toHaveURL(/\/login\?next=/);
  await fillWhenReady(page.getByRole('textbox', { name: 'Email' }), email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, email);
  await expect(page).toHaveURL('/dashboard/settings');
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible();
});

/** The first step of "Create event": what it is, and an evening of next month. */
const describeEvent = async (page: Page, name: string, day: number): Promise<void> => {
  await page.getByRole('textbox', { name: 'Event name' }).fill(name);
  await choose(page, 'What is it?', 'Garba and dandiya', 'dandiya');
  await chooseDay(page, 'Date', day, { nextMonth: true });
  await choose(page, 'Start time', '7:30 pm');
  await page.getByRole('button', { name: 'Continue' }).click();
};

/** A new venue, not saved yet. */
const describeVenue = async (page: Page): Promise<void> => {
  await page.getByRole('textbox', { name: 'Venue name' }).fill('Lamp Court');
  await listNamed(page, 'City').click();
  await popupOpened(page);
  await page.getByRole('searchbox', { name: 'Search: City' }).fill('Hampi');
  await page.getByRole('option', { name: /^Hampi/ }).click();
  await page.getByRole('textbox', { name: 'Places' }).fill('40');
};

test('an organizer creates an event, changes the draft and puts it on sale for buyers to find', async ({
  page,
  browser,
}) => {
  await openStore(page);
  const name = `Lamps ${uniqueEmail('x').slice(2, 10)}`;
  await page
    .getByRole('link', { name: /create event/i })
    .first()
    .click();
  const goOn = page.getByRole('button', { name: 'Continue' });
  await goOn.click();
  await expect(page.getByText('Give the event a name.')).toBeVisible();
  await describeEvent(page, name, 15);

  // The first event of a store needs a venue as well
  await describeVenue(page);
  await page.getByRole('button', { name: 'Save venue' }).click();
  await expect(page.getByRole('radio', { name: /Lamp Court/ })).toBeChecked();
  await goOn.click();
  await page.getByRole('textbox', { name: 'Price' }).fill('499.50');
  await expect(page.getByText('Buyers pay ₹517.18', { exact: true })).toBeVisible();
  // Whoever may take more in one order may have as many in all, and never fewer
  const inOneOrder = page.getByRole('group', { name: 'Most tickets in one order' });
  const forOnePerson = page.getByRole('group', { name: 'Most tickets for one person' });
  await inOneOrder.getByRole('button', { name: 'One more' }).click();
  await expect(forOnePerson.getByRole('status')).toHaveText('11');
  await expect(forOnePerson.getByRole('button', { name: 'One fewer' })).toBeDisabled();
  await forOnePerson.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('switch', { name: 'Limit per person' }).uncheck();
  await expect(forOnePerson.getByRole('status')).toHaveText('No limit');
  await page.getByRole('switch', { name: 'Limit per person' }).check();
  await goOn.click();
  await expect(page.getByText('₹19,980 if every ticket sells')).toBeVisible();
  const limits = page.getByText('Up to 11 tickets in one order and 12 per person.');
  await expect(limits).toBeVisible();
  // The narrowest phone has room for every button as well
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByRole('button', { name: 'Put on sale' })).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize(size);
  await expect(
    page.getByText('The final artwork is drawn when you save.').filter({ visible: true }),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByText('Saved as a draft', { exact: true })).toBeVisible();
  await expect(limits).toBeVisible();

  // Leaving with something typed is asked about, and staying keeps it
  await page.getByRole('link', { name: 'Change', exact: false }).first().click();
  const field = page.getByRole('textbox', { name: 'Event name' });
  await field.fill(`${name} again`);
  await page.getByRole('link', { name: 'Cancel' }).click();
  await page
    .getByRole('alertdialog', { name: 'Leave without saving?' })
    .getByRole('button', { name: 'Keep editing' })
    .click();
  await expect(field).toHaveValue(`${name} again`);
  for (let step = 0; step < 3; step++) {
    await goOn.click();
  }
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page
    .getByRole('alertdialog', { name: `Put ${name} again on sale?` })
    .getByRole('button', { name: 'Put on sale' })
    .click();
  await expect(page.getByText('It is on sale', { exact: true })).toBeVisible();
  await expect(limits).toBeVisible();
  await expect(page.getByText('Buyers can see it and buy now. Send them the link.')).toBeVisible();
  await expect(page.locator('.toast')).toContainText(`On sale: ${name} again`);

  // What it is can be changed while it sells, also to a word of one's own
  await expect(page.getByText('Buyers find it under Festivals, Dance and Hampi.')).toBeVisible();
  await page.getByRole('button', { name: 'Change what this event is' }).click();
  await choose(page, 'What is it?', 'Something else', 'zzz');
  await page.getByRole('textbox', { name: 'What would you call it?' }).fill('Kite flying');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toContainText(`Saved: what ${name} again is`);
  await expect(page.getByRole('region', { name: 'What it is' })).toContainText('Kite flying');
  await expect(
    page.getByText('In the full list and under Hampi, but under no category.', { exact: true }),
  ).toBeVisible();

  // For the next event there is a venue to choose, also after starting to add another
  await page.goto('/dashboard/shows/new');
  await describeEvent(page, 'Second night', 16);
  await page.getByRole('button', { name: 'Add a new venue' }).click();
  await page.getByRole('button', { name: 'Choose another instead' }).click();
  await page.getByRole('radio', { name: /Lamp Court/ }).check();
  await goOn.click();
  await expect(page.getByRole('heading', { name: 'What does it cost?' })).toBeVisible();

  const buyer = await (await browser.newContext()).newPage();
  await buyer.goto(`/explore?${new URLSearchParams({ q: name })}`);
  await buyer.getByRole('link', { name: new RegExp(`${name} again`) }).click();
  await expect(buyer.getByRole('heading', { level: 1, name: `${name} again` })).toBeVisible();
  await expect(buyer.getByText('₹517.18').first()).toBeVisible();
  await expect(buyer.getByText('Kite flying')).toHaveCount(0);
});

test('a venue and a draft are saved once, however slowly the next page comes', async ({ page }) => {
  const pressTwice = async (button: string, said: string, next: RegExp) => {
    const showPage = await holdBack(page, next);
    const save = page.getByRole('button', { name: button });
    await save.click();
    await expect(page.locator('.toast')).toContainText(said);
    await expect(save).toHaveAttribute('aria-busy', 'true');
    await expect(save).toBeDisabled();
    await save.click({ force: true });
    showPage();
    await expect(page).toHaveURL(next);
  };
  await openStore(page);
  await page.goto('/dashboard/shows/venues/new');
  await describeVenue(page);
  await pressTwice('Save venue', 'Venue saved: Lamp Court', /\/shows\/venues\/[\da-f-]{36}/);
  const { venues } = (await (await page.request.get(`${API_URL}/v1/venues`)).json()) as {
    venues: unknown[];
  };
  expect(venues).toHaveLength(1);

  await page.goto('/dashboard/shows/new');
  await describeEvent(page, 'Slow Evening', 15);
  await page.getByRole('radio', { name: /Lamp Court/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'Price' }).fill('0');
  await page.getByRole('button', { name: 'Continue' }).click();
  await pressTwice('Save as draft', 'Saved as a draft: Slow Evening', /\/shows\/[\da-f-]{36}/);
  await page.goto('/dashboard/shows?when=draft');
  await expect(page.getByRole('link', { name: /^Slow Evening/ })).toHaveCount(1);
});

test('an organizer adds a venue with uneven rows and draws its map', async ({ page }, {
  project,
}) => {
  await openStore(page);
  await page.goto('/dashboard/shows');
  await page.getByRole('link', { name: 'Venues' }).click();
  await page.getByRole('link', { name: 'Add a venue' }).click();
  await page.getByRole('textbox', { name: 'Venue name' }).fill('Fan House');
  await listNamed(page, 'City').click();
  await popupOpened(page);
  await page.getByRole('option', { name: /^Pune/ }).click();
  await page.getByRole('textbox', { name: 'Places' }).fill('60');
  await page.getByRole('button', { name: 'Add a section' }).click();
  const stalls = page.getByRole('group', { name: 'Section 2' });
  await stalls.getByRole('radio', { name: 'Numbered seats' }).check();
  await stalls.getByRole('textbox', { name: 'Rows' }).fill('3');
  await stalls.getByRole('textbox', { name: 'Seats in each row' }).fill('10, 11, 12');
  await stalls.getByRole('textbox', { name: 'Section name' }).fill('Stalls');
  await expect(page.getByText('Rows A to C, 10 to 12 seats: 33 places')).toBeVisible();
  await page.getByRole('button', { name: 'Remove Stalls' }).click();
  await expect(page.getByRole('group', { name: 'Stalls' })).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Removed: Stalls');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.toast')).toContainText('It is back');
  await expect(page.getByText('Rows A to C, 10 to 12 seats: 33 places')).toBeVisible();
  await page.getByRole('button', { name: 'Save venue' }).click();

  // Back does not lead to the form again, empty as if nothing had been saved
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Fan House');
  await expect(page.locator('.toast')).toContainText('Venue saved: Fan House');
  // On a phone it could lie over the map, where a finger draws below
  await page.getByRole('button', { name: 'Close this message' }).click();
  await page.waitForFunction(() => window.history.state?.inside === true);
  await page.goBack();
  await expect(title).toHaveText('Venues');
  await page.getByRole('link', { name: 'Draw the map of Fan House' }).click();

  // It starts with everything in rows, and nothing on top of anything else
  const map = page.getByRole('application');
  await expect(map.getByText('Stalls')).toBeVisible();
  const overlap = page.getByText('Sections on top of each other');
  await expect(overlap).toHaveCount(0);

  const middleOf = async (name: string) => {
    const { x, y, width, height } = (await map.getByText(name).boundingBox())!;
    return { x: x + width / 2, y: y + height / 2 };
  };
  // On a phone with a real finger, which must move the section and not the page
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    if (project.name === 'phone') {
      return moveFingers(page, [[from, to]]);
    }
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
  };
  await map.scrollIntoViewIfNeeded();
  await drag(await middleOf('Stalls'), await middleOf('Main floor'));
  await expect(listNamed(page, 'Chosen part')).toContainText('Stalls');
  await expect(overlap).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(overlap).toHaveCount(0);

  // With the keyboard: half a seat for every press
  const across = page.getByRole('spinbutton', { name: 'Across' });
  const before = Number(await across.inputValue());
  await map.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(across).toHaveValue(String(before + 1));
  await page.getByRole('slider', { name: 'Bend' }).fill('60');

  // The handle turns it: pulled to the right of the section, it faces right
  await map.scrollIntoViewIfNeeded(); // the fields are below it on a phone
  const handle = (await map.locator('[data-turn] circle').last().boundingBox())!;
  const stallsAt = await middleOf('Stalls');
  await drag(
    { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 },
    { x: stallsAt.x + 90, y: stallsAt.y },
  );
  const turn = page.getByRole('slider', { name: 'Turn' });
  await expect(turn).toHaveValue('90');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(turn).toHaveValue('0');

  // A stage that is taken back leaves something else chosen
  await choose(page, 'Chosen part', 'Stage');
  await page.getByRole('button', { name: 'Remove the stage' }).click();
  await page.getByRole('button', { name: 'Add a stage' }).click();
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Stage');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(listNamed(page, 'Chosen part')).toContainText('Main floor');
  await page.getByRole('button', { name: 'Undo' }).click();

  await page.getByRole('link', { name: 'All venues' }).click();
  await page
    .getByRole('alertdialog', { name: 'Leave without saving?' })
    .getByRole('button', { name: 'Keep editing' })
    .click();
  await page.getByRole('button', { name: 'Save map' }).click();
  await expect(page.locator('.toast')).toContainText(
    'Map saved. Buyers see it within five minutes.',
  );
  await page.reload();
  await choose(page, 'Chosen part', 'Stalls');
  await expect(page.getByRole('slider', { name: 'Bend' })).toHaveValue('60');
  await expect(across).toHaveValue(String(before + 1));

  const remove = page.getByRole('button', { name: 'Remove map' });
  await remove.click();
  await expect(page.locator('.toast')).toContainText('Map taken away. Buyers choose from a list.');
  await expect(remove).toHaveCount(0);
  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(page.locator('.toast')).toContainText('The map is back.');
  await page.reload();
  await choose(page, 'Chosen part', 'Stalls');
  await expect(page.getByRole('slider', { name: 'Bend' })).toHaveValue('60');
  await remove.click();
  await expect(remove).toHaveCount(0);
  await page.getByRole('link', { name: 'All venues' }).click();
  await expect(page.getByText('No map yet', { exact: false })).toBeVisible();
});

test('Back asks before it throws away an event, and one that could not go on sale is kept as a draft', async ({
  page,
}) => {
  await openStore(page);
  await page
    .getByRole('link', { name: /create event/i })
    .first()
    .click();
  const field = page.getByRole('textbox', { name: 'Event name' });
  await field.fill('Half a thought');
  const question = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await page.goBack();
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(field).toHaveValue('Half a thought');
  // Staying steps forward again, which takes the browser a moment
  await page.waitForFunction(() => window.history.state?.inside === true);
  await page.goBack();
  await question.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL('/dashboard');

  await page.goto('/dashboard/shows/new');
  await describeEvent(page, 'Lost Answer', 15);
  await describeVenue(page);
  await page.getByRole('button', { name: 'Save venue' }).click();
  await expect(page.getByRole('radio', { name: /Lamp Court/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'Price' }).fill('0');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.route('**/publish', (route) => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page
    .getByRole('alertdialog', { name: 'Put Lost Answer on sale?' })
    .getByRole('button', { name: 'Put on sale' })
    .click();
  await expect(page.getByText('Saved, but not on sale', { exact: true })).toBeVisible();
  await expect(page.getByText(/^No answer came from Kataar/)).toBeVisible();
  await expect(page.locator('.toast')).toContainText('We could not tell if it worked: Lost Answer');
  await page.goto('/dashboard/shows?when=draft');
  await expect(page.getByRole('link', { name: /^Lost Answer/ })).toHaveCount(1);
});

test('a sale shows up backstage, and a refund undoes it', async ({ page, browser }) => {
  const show = await showOnSale();
  const theirs = await (await browser.newContext()).newPage();
  const razorpay = await fakeRazorpay(theirs);
  await theirs.goto(show.path);
  const buyer = await signInFromHere(theirs);
  await buySeat(theirs, 'B', 4);

  await openDashboard(page, show, '/orders');
  const order = page.getByRole('link', { name: new RegExp(buyer) });
  await expect(order).toBeVisible();

  // The box says what is searched for, also when that changes without typing
  const box = page.getByRole('searchbox', { name: 'Email or order number' });
  await box.fill('nobody@example.test');
  await expect(
    page.getByRole('heading', { name: "Nothing for 'nobody@example.test'" }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Orders', exact: true }).click();
  await expect(box).toHaveValue('');
  await expect(order).toBeVisible();

  await page.goto(`/dashboard/shows/${show.eventId}`);
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await expect(page.getByText('1 of 20 sold, 19 free')).toBeVisible();
  await expect(page.getByText('The first ticket is out.')).toBeVisible();
  await order.click();
  // The buyer gave no name, and an address in type this large would break in the middle
  await expect(page.getByRole('heading', { level: 1, name: /^Order \w{8}$/ })).toBeVisible();
  await expect(page.getByText(buyer, { exact: true })).toBeVisible();
  await expect(page.getByText('Row B, seat 4')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('button', { name: 'Refund ₹2,588.50' }).click();
  const question = page.getByRole('alertdialog', { name: 'Refund ₹2,588.50?' });
  // Until the order has been read again, it cannot be refunded a second time
  const slow = Promise.withResolvers<void>();
  await page.route(`**/v1/orders/*`, async (route) => {
    await slow.promise;
    await route.continue();
  });
  const asked = page.waitForResponse('**/v1/checkouts/*/refund');
  await question.getByRole('button', { name: 'Refund ₹2,588.50' }).click();
  expect((await asked).ok()).toBe(true);
  for (const answer of ['Refund ₹2,588.50', 'Keep the order']) {
    await expect(question.getByRole('button', { name: answer })).toBeDisabled();
  }
  await page.keyboard.press('Escape');
  await expect(question).toBeVisible();
  slow.resolve();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Refund ₹2,588.50' })).toHaveCount(0);

  await razorpay.refundIs('failed');
  const again = page.getByRole('button', { name: 'Try the refund again' });
  await expect(
    page.getByText(/^Razorpay did not send ₹2,588\.50 back, so you still owe it to the buyer\./),
  ).toBeVisible();
  const inPayment = (term: string) =>
    page
      .locator('dl > div')
      .filter({ hasText: new RegExp(`^${term}`) })
      .getByRole('definition');
  for (const [term, amount] of [
    ['Buyer paid', '₹2,588.50'],
    ['Booking fee', '₹88.50'],
    ['Your tickets', '₹2,500'],
  ] as const) {
    await expect(inPayment(term)).toHaveText(amount);
  }
  await page.goto('/dashboard');
  await page.getByText(`₹2,588.50 did not reach ${buyer}`).waitFor();
  await page.getByRole('link', { name: `Open the order of ${buyer}` }).click();
  await again.click();
  await expect(page.locator('.toast')).toContainText('Refund on its way again: ₹2,588.50');
  await expect(again).toHaveCount(0);
  await theirs.goto('/tickets');
  await expect(theirs.getByRole('heading', { name: 'Money coming back' })).toBeVisible();
  await razorpay.refundIs('processed');
  await expect(page.getByText('Refunded', { exact: true })).toBeVisible();
});

test('sales are closed and reopened, and the words about an event on sale put better', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  const theirs = await (await browser.newContext()).newPage();
  await theirs.goto(show.path);
  await signInFromHere(theirs);
  await expect(theirs.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();

  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Close sales' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Close sales' }).click();
  await expect(page.getByText('Sales closed', { exact: true })).toBeVisible();

  // The buyer's page was open all along
  await pickSeat(theirs, 'B', 4);
  await expect(theirs.getByText('Sales have closed')).toBeVisible();
  await expect(
    theirs.getByText('The place you picked was not held, so others can take it.'),
  ).toBeVisible();

  // This page was opened directly, so the code of the list is not here yet. The keyboard waits for it
  await page.getByRole('button', { name: 'Change what this event is' }).click();
  await expect(listNamed(page, 'What is it?')).toBeFocused();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Change what this event is' })).toBeFocused();

  const change = page.getByRole('button', { name: 'Change what buyers read about this event' });
  await change.click();
  const about = page.getByRole('textbox', { name: 'About, optional' });
  await expect(about).toBeFocused();
  await about.fill('Two hours, no interval.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Two hours, no interval.')).toBeVisible();
  await expect(change).toBeFocused();

  await page.getByRole('button', { name: 'Reopen sales' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reopen sales' }).click();
  await expect(page.getByRole('button', { name: 'Close sales' })).toBeVisible();
  await theirs.reload();
  await expect(theirs.getByText('Two hours, no interval.')).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Pick seats in Stalls' })).toBeVisible();
});

test('an organizer says where to enter, who may come and who sells, while the event is on sale', async ({
  page,
  browser,
}) => {
  const show = await showOnSale({ venue: theatreWithMap });
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Change the age, the languages and the terms' }).click();
  const age = page.getByRole('textbox', { name: 'Youngest age' });
  await expect(age).toBeFocused();
  await age.fill('180');
  await expect(page.getByText('Use a number from 1 to 99.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await age.fill('16');
  await page.getByRole('group', { name: 'In which language?' }).getByText('Marathi').click();
  await page.getByRole('textbox', { name: 'Terms, optional' }).fill('No bags.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText(
    'Saved: what buyers of Monsoon Sessions have to know',
  );
  await expect(page.getByText('In Marathi', { exact: true })).toBeVisible();

  await page.goto('/dashboard/shows/venues');
  await page.getByRole('link', { name: 'Open Rang Bhavan' }).click();
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 18.942521, longitude: 72.823412 });
  await page.getByRole('button', { name: 'Change the address and the gates' }).click();
  await page.getByRole('textbox', { name: 'Address' }).fill('12, MG Road, Mumbai');
  await page.getByRole('button', { name: 'Use where I am now for Rang Bhavan' }).click();
  await expect(page.getByRole('textbox', { name: 'Place on the map', exact: true })).toHaveValue(
    '18.94252, 72.82341',
  );
  const addGate = page.getByRole('button', { name: 'Add a gate' });
  await addGate.click();
  await addGate.click();
  const [first, second] = [
    page.getByRole('group', { name: /^Gate (1|4)$/ }),
    page.getByRole('group', { name: 'Gate 2' }),
  ];
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(first.getByText('Name this gate, as it is written there.')).toBeVisible();
  await first.getByRole('textbox', { name: 'Gate', exact: true }).fill('Gate 4');
  await first
    .getByRole('textbox', { name: 'Place on the map, optional' })
    .fill('72.82344, 18.94391');
  await expect(first.getByText('Is this right?')).toBeVisible();
  await first
    .getByRole('textbox', { name: 'Place on the map, optional' })
    .fill('18.94391, 72.82344');
  await expect(first.getByText('Is this right?')).toHaveCount(0);
  await second.getByRole('textbox', { name: 'Gate', exact: true }).fill('Gate 2');
  // A section enters by one gate: choosing it there takes it from here
  await first.getByText('Stalls').click();
  await expect(first.getByRole('checkbox', { name: 'Stalls' })).toBeChecked();
  await second.getByText('Stalls').click();
  await expect(first.getByRole('checkbox', { name: 'Stalls' })).not.toBeChecked();
  await first.getByText('Stalls').click();
  await page.getByRole('button', { name: 'Remove Gate 2' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Saved: the way to Rang Bhavan');
  await expect(
    page.getByRole('button', { name: 'Change the address and the gates' }),
  ).toBeFocused();

  await page.goto('/dashboard/settings/organization');
  await fillWhenReady(page.getByRole('textbox', { name: 'Legal name' }), 'Indie Nights LLP');
  await page.getByRole('textbox', { name: 'Address', exact: true }).fill('4, Lamp Street, Mumbai');
  await page.getByRole('textbox', { name: 'Email for buyers' }).fill('hello@indie.test');
  await page.getByRole('textbox', { name: 'GSTIN, optional' }).fill('12345');
  await page.getByRole('button', { name: 'Save who sells' }).click();
  await expect(page.getByText('It has fifteen characters, as in 29ABCDE1234F1Z5.')).toBeVisible();
  await page.getByRole('textbox', { name: 'GSTIN, optional' }).fill('29abcde1234f1z5');
  await page.getByRole('button', { name: 'Save who sells' }).click();
  await expect(page.locator('.toast')).toContainText('Saved: who sells');

  const buyer = await (await browser.newContext()).newPage();
  await buyer.goto(show.path);
  await expect(buyer.getByText('From 16 years. In Marathi')).toBeVisible();
  await expect(
    buyer.getByRole('region', { name: 'Good to know' }).getByText('For Stalls'),
  ).toBeVisible();
  await expect(buyer.getByRole('region', { name: 'Who sells this' })).toContainText(
    'GSTIN 29ABCDE1234F1Z5',
  );
});

test('sales open later, with a waiting room, or as soon as the organizer says so', async ({
  page,
}) => {
  await openDashboard(page, await showOnSale({ free: true }));
  await page.goto('/dashboard/shows/new');
  await describeEvent(page, 'Late Bells', 15);
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await page
    .getByRole('group', { name: 'When do sales open?' })
    .getByRole('radio', { name: 'At a set time' })
    .check();
  await page.getByRole('switch', { name: 'Waiting room' }).check();
  await goOn.click();
  await expect(page.getByText('Choose the day sales open.')).toBeVisible();
  await page.getByRole('button', { name: /^Opening day/ }).click();
  await popupOpened(page);
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: /\b10\b/ }).click();
  await choose(page, 'Opening time', '12:00 pm');
  await goOn.click();
  await expect(page.getByText(/^Sales open \w+ 10 \w+, 12 noon$/)).toBeVisible();
  await page.getByRole('button', { name: 'Put on sale' }).click();
  const question = page.getByRole('alertdialog', { name: 'Put Late Bells on sale?' });
  await expect(question).toContainText(/buy from 10 \w+, 12 noon/);
  await question.getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.getByText('Buyers can see it now', { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      /^Sales open by themselves on \w+ 10 \w+, 12 noon\. Send the link before then\.$/,
    ),
  ).toBeVisible();
  await expect(page.getByText('Nobody has joined yet')).toBeVisible();

  const opening = page.getByRole('heading', { name: 'Opening' });
  await page.getByRole('button', { name: 'Change when sales open' }).click();
  await choose(page, 'Opening time', '1:00 pm');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/^Opens 10 \w+, 1:00 pm$/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Open sales now' }).click();
  await page
    .getByRole('alertdialog', { name: 'Open sales now?' })
    .getByRole('button', { name: 'Open sales' })
    .click();
  await expect(opening).toBeHidden();
  await expect(page.getByText('On sale', { exact: true })).toBeVisible();
});

/** Of the picture that somebody sees now, whether it has come and stands whole. */
const shownPicture = (page: Page) =>
  page.locator('.poster-picture').filter({ visible: true }).first();
const hasCome = (page: Page) =>
  expect
    .poll(() =>
      shownPicture(page).evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
      ),
    )
    .toBe(true);

test('an organizer puts an own picture on the poster of an event on sale, and buyers and shared links have it', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(page.getByRole('heading', { name: 'Drawn by us' })).toBeVisible();
  await page.getByRole('button', { name: 'Change the poster' }).click();
  const field = page.getByLabel('Poster, optional');
  await expect(field).toBeFocused();
  const save = page.getByRole('button', { name: 'Save' });
  await expect(save).toBeDisabled();

  await field.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Bring chairs'),
  });
  await expect(
    page.getByText('This file is not a picture we can use. Send a JPEG, PNG or WebP.'),
  ).toBeVisible();
  // One that only says it is a picture is found out when it is opened
  await field.setInputFiles({
    name: 'poster.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('Bring chairs'),
  });
  await expect(page.getByText('Checking your picture')).toBeVisible();
  await expect(
    page.getByText('This file is not a picture we can use. Send a JPEG, PNG or WebP.'),
  ).toBeVisible();
  await expect(save).toBeDisabled();

  // The connection is gone on the way
  await page.route('**/uploads/**', (route) => route.abort(), { times: 1 });
  await field.setInputFiles(await pictureOf(page, 300, 400));
  await expect(page.getByText(/connection/)).toBeVisible();
  await expect(save).toBeDisabled();
  await field.setInputFiles(await pictureOf(page, 300, 400));
  await expect(
    page.getByText(/^This picture is small, so buyers see it at its own size/),
  ).toBeVisible();
  await field.setInputFiles(await pictureOf(page, 1600, 900));
  await expect(page.getByText(/^JPEG, PNG or WebP, up to 10 MB/)).toBeVisible();
  await save.click();
  await expect(page.getByText(`Poster saved: ${show.name}`)).toBeVisible();
  await expect(page.getByText(/^Your own picture\./)).toBeVisible();

  const buyer = await browser.newPage();
  // A page of an event is kept for a while
  await expect(async () => {
    await buyer.goto(show.path);
    await expect(buyer.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /share\.jpg$/,
      { timeout: 500 },
    );
  }).toPass();
  await hasCome(buyer);
  // Whole, whatever its shape
  await expect(shownPicture(buyer)).toHaveCSS('object-fit', 'contain');
  // When it does not come, the poster we draw is there, with the name on it
  const sheet = buyer.locator('.poster').filter({ visible: true }).first();
  await expect(sheet).not.toContainText(show.name);
  await buyer.route('**/media/**', (route) => route.abort());
  await buyer.goto(`/${show.slug}`);
  await expect(buyer.locator('.poster-picture').filter({ visible: true })).toHaveCount(0);
  await expect(sheet).toContainText(show.name);
  await buyer.close();

  await page.getByRole('button', { name: 'Change the poster' }).click();
  await page.getByRole('button', { name: 'Take the picture away' }).click();
  await save.click();
  await expect(page.getByRole('heading', { name: 'Drawn by us' })).toBeVisible();
});

test('an organizer sells a festival of two days on one ticket', async ({ page, browser }) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows/new');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('textbox', { name: 'Event name' }).fill('Two Rivers');
  // It is sent while the rest is filled in, and is still on its way when that is done
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route('**/uploads/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByLabel('Poster, optional').setInputFiles(await pictureOf(page, 800, 1000));
  await choose(page, 'What is it?', 'Music festival', 'music fest');
  await choose(page, 'Start time', '12:00 pm');
  // Of one date the end is filled in, of several nobody can guess it
  await expect(listNamed(page, 'Ends at')).toContainText('3:00 pm');
  await page.getByRole('radio', { name: 'Several days, one ticket' }).check();
  await goOn.click();
  await expect(page.getByText('Choose the last day.')).toBeVisible();
  await expect(page.getByText('Choose when it ends.')).toBeVisible();
  await chooseDay(page, 'First day', 15, { nextMonth: true });
  await chooseDay(page, 'Last day', 16);
  await choose(page, 'Ends at', '1:00 am'); // in the night of the last day
  await choose(page, 'Doors open', '11:00 am');
  await goOn.click();
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await expect(page.getByRole('radio', { name: 'When it ends' })).toBeChecked();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();
  const times = [
    /^\w+ 15 \w+ \d{4}, 12 noon$/,
    /^to \w+ 17 \w+ \d{4}, 1:00 am$/,
    'Doors open 11:00 am',
  ];
  for (const line of times) {
    await expect(page.getByText(line)).toBeVisible();
  }
  await expect(page.getByText('They end when it ends')).toBeVisible();
  await expect(page.getByText(/^Your poster is still on its way\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save as draft' })).toBeDisabled();
  letGo();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  const days = page.getByText(/^\w+ 15 to \w+ 16 \w+, Rang Bhavan$/);
  await expect(days).toBeVisible();
  await hasCome(page);
  await expect(page.getByText(/Online sales end when it ends\./)).toBeVisible();

  await page.getByRole('link', { name: 'Change', exact: false }).first().click();
  await expect(page.getByRole('radio', { name: 'Several days, one ticket' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Take the picture away' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Last day/ })).toContainText(/\b16\b/);
  await expect(listNamed(page, 'Ends at')).toContainText('1:00 am');
  for (let step = 0; step < 3; step++) {
    await goOn.click();
  }
  await page.getByRole('button', { name: 'Put on sale' }).click();
  await page
    .getByRole('alertdialog', { name: 'Put Two Rivers on sale?' })
    .getByRole('button', { name: 'Put on sale' })
    .click();
  await expect(page.getByText('It is on sale', { exact: true })).toBeVisible();

  const theirs = await browser.newPage();
  await theirs.goto(`/${show.slug}`);
  await expect(theirs.getByRole('main')).toContainText(/to \w+ 16 \w+/);
  await theirs
    .getByRole('link', { name: /Two Rivers/ })
    .first()
    .click();
  await expect(theirs.getByRole('heading', { level: 1, name: 'Two Rivers' })).toBeVisible();
  for (const line of times) {
    await expect(theirs.getByText(line)).toBeVisible();
  }
  await theirs.close();
});

test('an organizer sees who got tickets, and what the check for robots did', async ({
  page,
  browser,
}) => {
  const show = await showOnSale({ free: true });
  const answered = page.waitForResponse('**/fairness');
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(page.getByRole('heading', { name: 'By section' })).toBeVisible();
  await answered;
  const report = page.getByRole('heading', { name: 'Who got tickets' });
  await expect(report).toBeHidden();

  const theirs = await (await browser.newContext()).newPage();
  await openEventSignedIn(theirs, show);
  await holdSeat(theirs, 'A', 1);
  await theirs.getByRole('button', { name: 'Get tickets' }).click();
  await expect(theirs.getByRole('link', { name: 'Show ticket' })).toBeVisible();

  await page.reload();
  await expect(report).toBeVisible();
  await expect(page.getByText('1 buyer', { exact: true })).toBeVisible();
  await expect(
    page.getByText('1 person came to the check for robots. Everyone got through.'),
  ).toBeVisible();
});

test('a filter that has not been answered yet cannot be continued', async ({ page }) => {
  const show = await showOnSale();
  const slow = Promise.withResolvers<void>();
  const continued: string[] = [];
  // The real, empty list, made to look as if it goes on
  await page.route('**/v1/orders?*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('cursor')) {
      continued.push(url.searchParams.get('status') ?? 'any');
    }
    if (url.searchParams.get('status') === 'refunded') {
      await slow.promise;
    }
    url.searchParams.delete('cursor');
    const response = await route.fetch({ url: url.href });
    await route.fulfill({ response, json: { ...(await response.json()), nextCursor: 'more' } });
  });
  await openDashboard(page, show, '/orders');
  const more = page.getByRole('button', { name: 'Show more' });
  // Two pages come by themselves, and the button is for the one after them
  await expect.poll(() => continued).toEqual(['any', 'any']);
  await expect(more).toBeVisible();

  await page.getByRole('link', { name: 'Refunded' }).click();
  await expect(more).toBeHidden();
  expect(continued).toEqual(['any', 'any']);
  slow.resolve();
  await expect(more).toBeVisible();
  await expect.poll(() => continued).toEqual(['any', 'any', 'refunded', 'refunded']);
  // What is still on its way must not be cut off by the end of the test
  await page.unrouteAll({ behavior: 'wait' });
});

test('an owner says where the money goes, and sees what is still to come', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  const theirs = await (await browser.newContext()).newPage();
  await fakeRazorpay(theirs);
  await theirs.goto(show.path);
  await signInFromHere(theirs);
  await buySeat(theirs, 'B', 4);

  await openDashboard(page, show, '/money');
  await page.getByRole('link', { name: 'Payouts', exact: true }).click();
  await expect(page.getByText('Add a bank account before the first event is due.')).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(show.name) })).toContainText(
    '₹2,441 so far',
  );

  await page.getByRole('link', { name: 'Set up payouts' }).click();
  await choose(page, 'Business type', 'LLP');
  await page.getByRole('textbox', { name: 'Legal name' }).fill('Indie Nights LLP');
  await page.getByRole('textbox', { name: 'PAN' }).fill('abcde1234');
  await page.getByRole('textbox', { name: 'Account holder' }).fill('Indie Nights');
  await page.getByRole('textbox', { name: 'Account number', exact: true }).fill('5010 0012 3456');
  await page.getByRole('textbox', { name: 'Account number again' }).fill('501000123456');
  await page.getByRole('textbox', { name: 'IFSC' }).fill('hdfc0001234');
  await page.getByRole('button', { name: 'Send to Razorpay' }).click();
  await expect(page.getByText('A PAN looks like ABCDE1234F.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'PAN' })).toBeFocused();
  await page.getByRole('textbox', { name: 'PAN' }).fill('abcde1234f');
  await page.getByRole('button', { name: 'Send to Razorpay' }).click();

  await expect(page.getByText(/^No payout leaves before/)).toBeVisible();
  await expect(page.locator('.toast')).toContainText('Bank details sent to Razorpay');
  await expect(page.getByText('Indie Nights, account ending 3456')).toBeVisible();
  await expect.poll(() => lastMailTo(show.email, 'New bank account')).toContain('ending in 3456');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: test.info().outputPath('payouts.png'), fullPage: true });

  await page.getByRole('link', { name: 'Change bank account' }).click();
  await page.getByRole('textbox', { name: 'Account holder' }).fill('Indie Nights');
  await page.getByRole('textbox', { name: 'Account number', exact: true }).fill('999900001111');
  await page.getByRole('textbox', { name: 'Account number again' }).fill('999900001111');
  await page.getByRole('textbox', { name: 'IFSC' }).fill('HDFC0001234');
  await page.getByRole('button', { name: 'Change bank account' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Change bank account' }).click();
  await expect(page.getByText('Indie Nights, account ending 1111')).toBeVisible();

  await page.getByRole('link', { name: 'Sales report' }).click();
  await expect(page.getByRole('heading', { name: 'Tickets sold' })).toBeVisible();
  const day = page.getByRole('slider', { name: 'Day' });
  await expect(day).toHaveAttribute('aria-valuetext', /: 1 ticket, ₹2,500 sold$/);
  await day.press('ArrowLeft');
  await expect(day).toHaveAttribute('aria-valuetext', /: 0 tickets$/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download orders' }).click();
  expect((await download).suggestedFilename()).toMatch(/^orders-.*\.csv$/);
  await expect(page.locator('.toast')).toContainText('Orders downloaded');
  await page.screenshot({ path: test.info().outputPath('report.png'), fullPage: true });
  await choose(page, 'Period', 'Last month');
  await expect(page.getByRole('heading', { name: 'Nothing sold in these days' })).toBeVisible();
  await expect(page).toHaveURL(/period=last-month/);
});

test('an owner makes a key for their software, takes it back, and finds both in the activity', async ({
  page,
}) => {
  await openStore(page);
  await page.goto('/dashboard/settings/developers');
  await page.getByRole('link', { name: 'How the API works' }).click();
  await expect(page.getByRole('heading', { name: 'Kataar API' })).toBeVisible();
  const holding = page.getByRole('region', { name: 'Hold seats or places for a buyer' });
  await expect(holding).toContainText('POST /v1/events/{eventId}/holds');
  await holding.getByText('Body').click();
  await expect(holding.getByText('generalAdmission').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('docs.png') });
  await page.goBack();
  await page.getByRole('button', { name: 'New key' }).click();
  await page.getByRole('button', { name: 'Create key' }).click();
  await expect(page.getByText('Give the key a name.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Name' }).fill('Box office till');
  await page.getByRole('button', { name: 'Create key' }).click();
  const shown = page.getByRole('group', { name: 'The new API key' });
  await expect(shown.locator('code')).toHaveText(/^\w{20,}$/);
  await shown.getByRole('button', { name: 'I have saved it' }).click();
  await expect(shown).toBeHidden();
  await page.getByRole('button', { name: 'Revoke Box office till' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(page.locator('.toast')).toContainText('Key revoked: Box office till');

  await page.getByRole('link', { name: 'Activity' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'revoked the API key Box office till' }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('activity.png'), fullPage: true });
  await choose(page, 'Kind', 'Refunds');
  await expect(page.getByRole('heading', { name: 'Nothing like that so far' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('opened the store')).toBeVisible();
});

test('an owner adds an address for their software, tries it, turns it off and removes it', async ({
  page,
}) => {
  await openStore(page);
  await page.goto('/dashboard/settings/developers');
  await page.getByRole('button', { name: 'Add an address' }).click();
  await page.getByRole('button', { name: 'Add address' }).click();
  await expect(page.getByText('Use a full address that starts with https://.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Address' }).fill('https://127.0.0.1/hooks');
  await page.getByRole('button', { name: 'Add address' }).click();
  await expect(page.getByText('This address cannot be reached from the internet.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Address' }).fill('https://hooks.example.com/kataar');
  await page.getByRole('button', { name: 'Add address' }).click();
  await expect(page.getByRole('group', { name: 'The signing secret' }).locator('code')).toHaveText(
    /^whsec_/,
  );
  await page.getByRole('button', { name: 'I have saved it' }).click();

  await expect(page.getByRole('heading', { name: 'hooks.example.com/kataar' })).toBeVisible();
  await page.getByRole('button', { name: 'Send a test' }).click();
  await expect(page.getByText('Waiting to be sent')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('webhook.png'), fullPage: true });
  await page.getByRole('button', { name: 'Turn off' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('button', { name: 'Send a test' })).toBeDisabled();
  await expect(page.getByText('Turn it on first.')).toBeVisible();
  await page.getByRole('link', { name: 'Failed' }).click();
  await expect(page.getByText('Not sent, because the address was turned off.')).toBeVisible();
  await page.getByRole('button', { name: 'Remove this address' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('No addresses yet')).toBeVisible();
});
