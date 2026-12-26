import { randomUUID } from 'node:crypto';
import { type APIRequestContext, expect, type Locator, type Page, request } from '@playwright/test';
import {
  categoryOfType,
  type EventCategory,
  type EventType,
  isOuting,
  type Json,
  type RoomFigures,
  type RoomView,
  type Visit,
} from '@kataar/shared';
import { API_URL, FAKE_URL, GATE_URL, MAILPIT_URL, OPERATOR_URL, WEB_URL } from '@e2e/addresses';
import { theatre } from '@e2e/venues';

export const uniqueEmail = (label: string) => `${label}-${randomUUID().slice(0, 8)}@example.test`;

/** Kataar also writes to organizers at moments of its own, so the newest of all may be any. */
export const readLatestMail = async (email: string, subject: string): Promise<string> => {
  const mailpit = await request.newContext({ baseURL: MAILPIT_URL });
  let mailId: string | undefined;
  await expect
    .poll(async () => {
      const response = await mailpit.get('/api/v1/search', {
        params: { query: `to:"${email}" subject:"${subject}"` },
      });
      const { messages } = (await response.json()) as { messages: { ID: string }[] };
      mailId = messages[0]?.ID;
      return mailId;
    })
    .toBeTruthy();
  const response = await mailpit.get(`/api/v1/message/${mailId}`);
  const { Text: text } = (await response.json()) as { Text: string };
  await mailpit.dispose();
  return text;
};

/** Each code works once, and somebody who signs in twice has the first one's mail as well. */
const usedCodes = new Set<string>();

const readUnusedCode = async (email: string): Promise<string> => {
  let code = '';
  // Mail is sent after the answer, and an earlier code may still be the newest one
  await expect
    .poll(async () => {
      code = findCode(await readLatestMail(email, 'sign-in code'));
      return code !== '' && !usedCodes.has(code);
    })
    .toBe(true);
  usedCodes.add(code);
  return code;
};

const findCode = (mail: string): string => mail.match(/\b\d{8}\b/)?.[0] ?? '';
export const findLink = (mail: string): string => mail.match(/https?:\/\/\S+/)?.[0] ?? '';

const post = async <T>(api: APIRequestContext, path: string, data?: object): Promise<T> => {
  const response = await api.post(path, data ? { data } : {});
  if (!response.ok()) {
    throw new Error(`POST ${path} answered ${response.status()}: ${await response.text()}`);
  }
  return (await response.json()) as T;
};

export interface Show {
  organizer: APIRequestContext;
  email: string;
  eventId: string;
  slug: string;
  name: string;
  path: string;
}

interface ShowSettings {
  free?: boolean;
  venue?: typeof theatre;
  name?: string;
  category?: EventCategory;
  type?: EventType;
  city?: string;
  /** Left out: just enough for an outing to stand under Outdoors. */
  visit?: Partial<Visit>;
  endsAt?: string;
  salesOpenAt?: string;
  waitingRoom?: boolean;
  startsAt?: string;
  moreDates?: string[];
  guessedEnd?: string;
  unchecked?: boolean;
  floorPlaces?: number;
  /** The last one costs what they cost. */
  batches?: {
    name: string;
    priceMinor: number;
    opensAt?: string;
    endsAt?: string;
    quantity?: number;
  }[];
  otherEvents?: { name: string; startsAt?: string; endsAt?: string; salesEndAt?: string }[];
}

interface CreatedVenue {
  id: string;
  sections: { id: string; name: string }[];
}

export const createShowOnSale = async (settings: ShowSettings = {}): Promise<Show> => {
  const {
    name = 'Monsoon Sessions',
    startsAt = '2030-01-15T14:30:00.000Z',
    moreDates = [],
    otherEvents = [],
    unchecked = false,
  } = settings;
  const { organizer, email, slug } = await createOrganizer(unchecked);
  const venue = await createVenue(organizer, settings);
  const facts = {
    startsAt,
    ...describeEvent(settings, venue),
    ticketTypes: listTicketTypes(settings, venue),
  };
  const mainEvent = { name, startsAt, moreDates: moreDates.map((date) => ({ startsAt: date })) };
  const [eventId] = await Promise.all(
    [mainEvent, ...otherEvents].map((event) => putOnSale(organizer, { ...facts, ...event })),
  );
  return { organizer, email, eventId: eventId!, slug, name, path: `/${slug}/events/${eventId}` };
};

/** The test's Kataar knows from the address whether to look at the organizer first. */
const createOrganizer = async (unchecked: boolean) => {
  const organizer = await request.newContext({
    baseURL: API_URL,
    extraHTTPHeaders: { origin: WEB_URL },
  });
  const email = uniqueEmail('organizer');
  const slug = `${unchecked ? 'unchecked' : 'show'}-${randomUUID().slice(0, 8)}`;
  await post(organizer, '/v1/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  await post(organizer, '/v1/auth/sign-in/email-otp', { email, otp: await readUnusedCode(email) });
  await post(organizer, '/v1/auth/update-user', { name: 'Organizer' });
  await post(organizer, '/v1/auth/organization/create', { name: 'Indie Nights', slug });
  return { organizer, email, slug };
};

const createVenue = (organizer: APIRequestContext, { venue = theatre, city }: ShowSettings) =>
  post<CreatedVenue>(organizer, '/v1/venues', {
    name: 'Rang Bhavan',
    city,
    timezone: 'Asia/Kolkata',
    stage: venue.stage,
    sections: venue.sections.map(({ priceMinor: _price, ...section }) => section),
  });

const describeEvent = (
  {
    category,
    type,
    visit = outingVisit(type, category),
    salesOpenAt,
    waitingRoom,
    endsAt,
    guessedEnd,
    floorPlaces,
  }: ShowSettings,
  { id, sections }: CreatedVenue,
) => {
  const floor = sections.find((section) => section.name === 'Floor');
  return {
    venueId: id,
    category,
    type,
    salesOpenAt,
    waitingRoom,
    ...visit,
    endsAt,
    ...(guessedEnd && { endsAt: guessedEnd, endIsGuess: true }),
    ...(floorPlaces && { sectionLimits: [{ sectionId: floor?.id, places: floorPlaces }] }),
  };
};

const outingVisit = (
  type: EventType | undefined,
  category: EventCategory = type ? categoryOfType(type) : 'other',
): Partial<Visit> =>
  isOuting({ type: type ?? null, category }) ? { level: 'easy', weather: 'goes_ahead' } : {};

/** Sections with the same price share it. */
const listTicketTypes = (
  { venue = theatre, free = false, batches }: ShowSettings,
  created: CreatedVenue,
) => {
  const sections = venue.sections.map((section, index) => ({
    ...section,
    id: created.sections[index]?.id,
  }));
  const sectionsByPrice = Map.groupBy(sections, ({ priceMinor }) => priceMinor);
  return [...sectionsByPrice].map(([priceMinor, group]) => {
    const { name } = group[0]!;
    return {
      name: group.length > 1 ? `Tier ${priceMinor}` : name,
      priceMinor: free ? 0 : priceMinor,
      currency: 'INR',
      sectionIds: group.map(({ id }) => id),
      ...(name === 'Stalls' && { batches }),
    };
  });
};

const putOnSale = async (organizer: APIRequestContext, event: object): Promise<string> => {
  const { id } = await post<{ id: string }>(organizer, '/v1/events', event);
  await post(organizer, `/v1/events/${id}/publish?dates=coming`);
  return id;
};

export const runOperatorCommand = async (...words: string[]): Promise<void> => {
  const response = await fetch(OPERATOR_URL, { method: 'POST', body: JSON.stringify(words) });
  expect(response.ok, await response.text()).toBe(true);
};

export const setSalesOpening = async (
  { organizer, eventId }: Show,
  { waitingRoom, at = null }: { waitingRoom: boolean; at?: string | null },
): Promise<void> => {
  const response = await organizer.put(`/v1/events/${eventId}/opening`, {
    data: { salesOpenAt: at, waitingRoom },
  });
  expect(response.ok()).toBe(true);
};

export const loadRoom = async ({ organizer, eventId }: Show) =>
  (await (await organizer.get(`${GATE_URL}/rooms/${eventId}`)).json()) as Json<RoomView>;

export const loadQueueFigures = async ({ organizer, eventId }: Show) =>
  (await (await organizer.get(`/v1/events/${eventId}/room`)).json()) as RoomFigures;

export const setTabHidden = (page: Page, isHidden: boolean) =>
  page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      // Up to the window too, as the browser's own
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    },
    isHidden ? 'hidden' : 'visible',
  );

export const listKeptKeys = (page: Page) =>
  page.evaluate(() =>
    [localStorage, sessionStorage]
      .flatMap((storage) => Object.keys(storage))
      .filter((key) => key.startsWith('kataar:')),
  );

export const changeAnswer = <Answer>(
  page: Page,
  url: string | RegExp,
  change: (answer: Answer) => unknown,
) =>
  page.route(url, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change((await response.json()) as Answer) });
  });

const readableByPage = (page: Page) => ({
  'access-control-allow-origin': new URL(page.url()).origin,
  'access-control-allow-credentials': 'true',
});

/** The returned function counts them all. */
export const refuseOnce = async (
  page: Page,
  url: string,
  status: number,
  json: object,
): Promise<() => number> => {
  let requestCount = 0;
  await page.route(url, (route) => {
    requestCount++;
    if (requestCount > 1) {
      return route.fallback();
    }
    return route.fulfill({ status, headers: readableByPage(page), json });
  });
  return () => requestCount;
};

export const HOLDS = '**/v1/store/*/events/*/holds';

/** The API does what it is asked, and nobody hears of it: the connection breaks, or a gateway in between answers with `gatewayStatus`. */
export const loseAnswerOnce = async (
  page: Page,
  url: string,
  gatewayStatus?: number,
): Promise<void> => {
  let isLost = false;
  await page.route(url, async (route) => {
    if (isLost) {
      return route.fallback();
    }
    const response = await route.fetch();
    // The bot check may be asked for first
    if (!response.ok()) {
      return route.fulfill({ response });
    }
    isLost = true;
    await (gatewayStatus
      ? route.fulfill({ status: gatewayStatus, headers: readableByPage(page) })
      : route.abort());
  });
};

/** The narrowest phone that people still use. Nothing may stand beyond its edge. */
export const fitsNarrowPhone = async (page: Page) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
};

/** On a phone the name of a store needs the room of this link, and its footer leads there. */
export const findWayToExplore = (page: Page) =>
  page.getByRole('link', { name: /^(Explore|Ticketing by Kataar)$/ }).first();

export const holdBackRequests = async (page: Page, url: string | RegExp): Promise<() => void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(url, async (route) => {
    await promise;
    // Not `continue`: a test may also change this answer
    await route.fallback();
  });
  return resolve;
};

/**
 * Keeps the code of the page back, or only the files that have `words` in them, until the returned function is called: a slow phone,
 * on which what the server drew is there long before it can answer. The page has to be opened with `waitUntil: 'commit'`.
 */
export const holdBackScripts = async (page: Page, words = ''): Promise<() => void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(/\/_next\/static\/.+\.js/, async (route) => {
    const response = await route.fetch();
    const body = await response.text().catch(() => null);
    const isTestOver = body === null;
    if (isTestOver) {
      return;
    }
    if (body.includes(words)) {
      await promise;
    }
    await route.fulfill({ response, body });
  });
  return resolve;
};

/**
 * Waits until the code behind something the server drew is there. Until then a page loses what is typed into it. Nothing on the
 * page shows this, so it is asked of React. Not needed for buttons with `replayEarlyPress`.
 */
export const waitUntilInteractive = (control: Locator) =>
  expect
    .poll(() =>
      control.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith('__reactProps')),
      ),
    )
    .toBe(true);

export const fillWhenReady = async (field: Locator, text: string) => {
  await waitUntilInteractive(field);
  await field.fill(text);
};

export const signInWithCode = async (page: Page, email = uniqueEmail('buyer')): Promise<string> => {
  await fillWhenReady(page.getByRole('textbox', { name: /email/i }), email);
  await page.keyboard.press('Enter');
  await typeMailedCode(page, email);
  return email;
};

/** Answers with the email. */
export const signInFromHere = async (page: Page): Promise<string> => {
  const { pathname: from } = new URL(page.url());
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  const email = await signInWithCode(page);
  // Not a glob: the sign-in page's own address ends with this path too
  await page.waitForURL(({ pathname }) => pathname === from);
  // The page is loaded anew, and could lose a press until its code is there
  await waitUntilInteractive(page.getByRole('button', { name: 'Account' }));
  return email;
};

export const expectHeading = (page: Page, title: string | RegExp, timeout?: number) =>
  expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout });

/**
 * Lets time pass on the page, half a minute at a time, until it says so without being loaded again. Once is not enough: what the gate
 * said may be in the browser's cache for a real second, and a page that asks the API waits a moment by chance. A page that needs more
 * than two and a half minutes is too slow.
 */
export const expectHeadingInTime = (page: Page, title: string | RegExp) => {
  let jumpsLeft = 5;
  return expect(async () => {
    if (jumpsLeft > 0) {
      jumpsLeft--;
      await page.clock.fastForward(32_000);
    }
    await expectHeading(page, title, 1_500);
  }).toPass({ timeout: 20_000 });
};

export const openSigningIn = async (page: Page, show: Show, signIn: string): Promise<void> => {
  await page.goto(show.path);
  await page.getByRole('link', { name: signIn }).click();
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}`);
};

export const openEventSignedIn = async (page: Page, show: Show): Promise<void> => {
  await page.goto(`/${show.slug}`);
  await page
    .getByRole('link', { name: new RegExp(show.name) })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await signInFromHere(page);
};

export const signUp = async (page: Page, email: string, name: string): Promise<void> => {
  await fillWhenReady(page.getByRole('textbox', { name: 'Your name' }), name);
  await page.getByRole('textbox', { name: 'Work email' }).fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, email);
};

export const typeMailedCode = async (page: Page, email: string): Promise<void> => {
  const codeField = page.getByRole('textbox', { name: /code/i }).first();
  await expect(codeField).toBeVisible();
  await codeField.fill(await readUnusedCode(email));
};

export const openDashboard = async (page: Page, { email }: Pick<Show, 'email'>, path = '') => {
  await page.goto(`/login?next=/dashboard${path}`);
  await fillWhenReady(page.getByRole('textbox', { name: 'Email' }), email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, email);
  await page.waitForURL(`/dashboard${path}`);
};

/**
 * Waits until a list or calendar stands still. While it slides in on a busy machine, Playwright takes it for unstable, scrolls the
 * page to try again, and then clicks where it was before the scroll. That closes it, and the test waits for ever.
 */
export const waitForPopup = async (page: Page): Promise<Locator> => {
  const popup = page.locator('.drop:not([data-exiting])');
  await expect(popup).toBeVisible();
  await popup.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  return popup;
};

/** Waits until what slides in stands still. On a busy machine a press lands where it was a moment before. */
export const waitUntilStill = async (part: Locator): Promise<void> => {
  await expect(part).toBeVisible();
  await part.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
};

export const openSeats = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Pick seats in Stalls' }).click();
  await waitUntilStill(page.locator('dialog.sheet'));
};

/** Until the page knows which one is new, its link leads to all of them. */
export const openNewTicket = async (page: Page): Promise<void> => {
  const link = page.getByRole('link', { name: 'Show ticket' });
  await expect(link).toHaveAttribute('href', /\/tickets\/./);
  await link.click();
};

/** The button that opens one of our own lists. Its spoken name also has what is chosen. */
export const findSelect = (page: Page, name: string) =>
  page.getByRole('button').and(page.getByLabel(name, { exact: true }));

export const findTitleWord = (page: Page, words: string | RegExp) =>
  page.getByRole('heading', { level: 1 }).getByRole('button', { name: words });

export const changeTitleWord = async (
  page: Page,
  word: string,
  option: string,
  typed?: string,
): Promise<void> => {
  await findTitleWord(page, word).click();
  const popup = await waitForPopup(page);
  if (typed) {
    await popup.getByRole('searchbox').fill(typed);
  }
  await popup.getByRole('option', { name: new RegExp(`^${option}`) }).click();
};

/** An option may say more than its name. */
export const chooseOption = async (
  page: Page,
  list: string,
  option: string,
  word?: string,
): Promise<void> => {
  await findSelect(page, list).click();
  const popup = await waitForPopup(page);
  if (word) {
    await page.getByRole('searchbox', { name: `Search: ${list}` }).fill(word);
  }
  await popup.getByRole('option', { name: new RegExp(`^${option}`) }).click();
};

/** The calendar opens at the day that is chosen already, or at this month. */
export const chooseDay = async (
  page: Page,
  label: string,
  day: number,
  { nextMonth = false } = {},
): Promise<void> => {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  await waitForPopup(page);
  if (nextMonth) {
    await page.getByRole('button', { name: 'Next month' }).click();
  }
  await page.getByRole('gridcell', { name: new RegExp(`\\b${day}\\b`) }).click();
};

/** Somebody else takes these seats of the Stalls, counted from A1 on. The organizer can hold seats at once only one time. Answers with the hold. */
export const takeSeats = async (
  { organizer, slug, eventId }: Show,
  from: number,
  to: number,
): Promise<string> => {
  const event = `/v1/store/${slug}/events/${eventId}`;
  const { sections } = (await (await organizer.get(event)).json()) as {
    sections: { id: string; name: string }[];
  };
  const stalls = sections.find(({ name }) => name === 'Stalls')!;
  const { seatIds } = (await (
    await organizer.get(`${event}/sections/${stalls.id}/seats`)
  ).json()) as { seatIds: string[] };
  const hold = await organizer.post(`/v1/events/${eventId}/holds`, {
    data: { seatIds: seatIds.slice(from, to), generalAdmission: [] },
  });
  expect(hold.ok()).toBe(true);
  return ((await hold.json()) as { id: string }).id;
};

export const pressHoldForSeat = async (page: Page, row: string, number: number): Promise<void> => {
  await openSeats(page);
  await page.getByRole('gridcell', { name: new RegExp(`^Row ${row}, seat ${number}\\b`) }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
};

export const holdSeat = async (page: Page, row: string, number: number): Promise<void> => {
  await pressHoldForSeat(page, row, number);
  await page.waitForURL('**/checkout/**');
};

/** Needs `fakeRazorpay` first. */
export const buySeat = async (page: Page, row: string, number: number): Promise<void> => {
  await holdSeat(page, row, number);
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
};

/**
 * Stands in for Razorpay's hosted script: opening the window pays the order at the fake provider and delivers its
 * signed webhook to the API, as Razorpay would. `closeFirst` makes the buyer close the first window without paying.
 * With `confirms: 'later'` the window says that it was paid, and the webhook waits for `confirmPayment`.
 */
export const fakeRazorpay = async (
  page: Page,
  {
    closeFirst = false,
    confirms = 'at once',
  }: { closeFirst?: boolean; confirms?: 'at once' | 'later' } = {},
) => {
  const http = await request.newContext();
  let lastOrderId = '';
  const deliver = async (path: string) => {
    const delivery = await post<{ body: string; headers: Record<string, string> }>(
      http,
      `${FAKE_URL}/test/razorpay/orders/${lastOrderId}/${path}`,
    );
    const answer = await http.post(`${API_URL}/v1/webhooks/razorpay`, {
      data: Buffer.from(delivery.body),
      headers: delivery.headers,
    });
    expect(answer.ok()).toBe(true);
  };
  await page.exposeFunction('openAtFakeRazorpay', async (orderId: string, isClosed: boolean) => {
    lastOrderId = orderId;
    if (!isClosed && confirms === 'at once') {
      await deliver('pay');
    }
  });
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        let closeNext = ${closeFirst};
        window.Razorpay = class {
          constructor(options) { this.options = options; }
          async open() {
            const isClosed = closeNext;
            closeNext = false;
            await window.openAtFakeRazorpay(this.options.order_id, isClosed);
            if (isClosed) { this.options.modal.ondismiss(); } else { this.options.handler(); }
          }
        };`,
    }),
  );
  return {
    confirmPayment: () => deliver('pay'),
    /** What became of the newest refund of the order paid last, once Kataar has asked for it. */
    settleRefund: (outcome: 'processed' | 'failed') =>
      expect(() => deliver(`refund/${outcome}`)).toPass({ timeout: 10_000 }),
  };
};

type Finger = { x: number; y: number };

/**
 * Moves fingers across the screen, each from its first point to its second. Real touch events, because Chrome's
 * ready-made gestures (`Input.synthesizeScrollGesture`) never scroll the page on Linux, where CI runs.
 */
export const moveFingers = async (page: Page, fingers: [from: Finger, to: Finger][]) => {
  const touch = await page.context().newCDPSession(page);
  const steps = 10;
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: fingers.map(([from], id) => ({ ...from, id })),
  });
  for (let step = 1; step <= steps; step++) {
    const touchPoints = fingers.map(([from, to], id) => ({
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
      id,
    }));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints });
    await page.waitForTimeout(16);
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
};

export const drawPicture = async (page: Page, width: number, height: number) => {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const paint = canvas.getContext('2d')!;
      paint.fillStyle = '#0a7';
      paint.fillRect(0, 0, w!, h!);
      return canvas.toDataURL('image/png').split(',')[1]!;
    },
    [width, height],
  );
  return { name: 'poster.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
};
