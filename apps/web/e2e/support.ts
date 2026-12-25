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

/** The text of the newest mail to an address about something, once it has arrived. Kataar writes to organizers at moments of its own, so the newest of all may be any. */
export const lastMailTo = async (email: string, about: string): Promise<string> => {
  const mail = await request.newContext({ baseURL: MAILPIT_URL });
  let id: string | undefined;
  await expect
    .poll(async () => {
      const found = (await (
        await mail.get('/api/v1/search', { params: { query: `to:"${email}" subject:"${about}"` } })
      ).json()) as { messages: { ID: string }[] };
      id = found.messages[0]?.ID;
      return id;
    })
    .toBeTruthy();
  const { Text } = (await (await mail.get(`/api/v1/message/${id}`)).json()) as { Text: string };
  await mail.dispose();
  return Text;
};

/** Each code works once, and somebody who signs in twice has the first one's mail as well. */
const usedCodes = new Set<string>();

const freshCode = async (email: string): Promise<string> => {
  let code = '';
  // Mail is sent after the answer, and an earlier code may still be the newest one
  await expect
    .poll(async () => {
      code = codeIn(await lastMailTo(email, 'sign-in code'));
      return code !== '' && !usedCodes.has(code);
    })
    .toBe(true);
  usedCodes.add(code);
  return code;
};

const codeIn = (mail: string): string => mail.match(/\b\d{8}\b/)?.[0] ?? '';
export const linkIn = (mail: string): string => mail.match(/https?:\/\/\S+/)?.[0] ?? '';

const post = async <T>(api: APIRequestContext, path: string, data?: object): Promise<T> => {
  const response = await api.post(path, data ? { data } : {});
  if (!response.ok()) {
    throw new Error(`POST ${path} answered ${response.status()}: ${await response.text()}`);
  }
  return (await response.json()) as T;
};

export interface Show {
  /** Calls the API as the organizer. */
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
  /** What its visitors have to know. Left out: just enough for an outing to stand under Outdoors. */
  visit?: Partial<Visit>;
  endsAt?: string;
  salesOpenAt?: string;
  waitingRoom?: boolean;
  startsAt?: string;
  /** More dates of the same event, on sale too. */
  moreDates?: string[];
  /** When we think it ends. Nobody has said so. */
  guessedEnd?: string;
  /** Kataar has not looked at this organizer yet. */
  unchecked?: boolean;
  /** How many places of the floor are sold, when not all of them. */
  floorPlaces?: number;
  /** Of the Stalls. The last one costs what they cost. */
  batches?: {
    name: string;
    priceMinor: number;
    opensAt?: string;
    endsAt?: string;
    quantity?: number;
  }[];
  /** More of their events at the same place, on sale too. */
  also?: { name: string; startsAt?: string; endsAt?: string; salesEndAt?: string }[];
}

const asOuting = (
  type: EventType | undefined,
  category: EventCategory = type ? categoryOfType(type) : 'other',
): Partial<Visit> =>
  isOuting({ type: type ?? null, category }) ? { level: 'easy', weather: 'goes_ahead' } : {};

/** A new organizer with one event on sale. */
export const showOnSale = async ({
  free = false,
  venue: { stage, sections } = theatre,
  name = 'Monsoon Sessions',
  category,
  type,
  city,
  visit = asOuting(type, category),
  endsAt,
  salesOpenAt,
  waitingRoom,
  startsAt = '2030-01-15T14:30:00.000Z',
  moreDates = [],
  guessedEnd,
  unchecked = false,
  floorPlaces,
  also = [],
  batches,
}: ShowSettings = {}): Promise<Show> => {
  const api = await request.newContext({ baseURL: API_URL, extraHTTPHeaders: { origin: WEB_URL } });
  const email = uniqueEmail('organizer');
  const slug = `${unchecked ? 'unchecked' : 'show'}-${randomUUID().slice(0, 8)}`;
  await post(api, '/v1/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  await post(api, '/v1/auth/sign-in/email-otp', { email, otp: await freshCode(email) });
  await post(api, '/v1/auth/update-user', { name: 'Organizer' });
  await post(api, '/v1/auth/organization/create', { name: 'Indie Nights', slug });
  const venue = await post<{ id: string; sections: { id: string; name: string }[] }>(
    api,
    '/v1/venues',
    {
      name: 'Rang Bhavan',
      city,
      timezone: 'Asia/Kolkata',
      stage,
      sections: sections.map(({ priceMinor: _price, ...section }) => section),
    },
  );
  const facts = {
    venueId: venue.id,
    category,
    type,
    salesOpenAt,
    waitingRoom,
    ...visit,
    endsAt,
    ...(guessedEnd && { endsAt: guessedEnd, endIsGuess: true }),
    ...(floorPlaces && {
      sectionLimits: [
        {
          sectionId: venue.sections.find((section) => section.name === 'Floor')?.id,
          places: floorPlaces,
        },
      ],
    }),
    ticketTypes: [...Map.groupBy(sections.entries(), ([, { priceMinor }]) => priceMinor)].map(
      ([priceMinor, group]) => ({
        name: group.length > 1 ? `Tier ${priceMinor}` : group[0]![1].name,
        priceMinor: free ? 0 : priceMinor,
        currency: 'INR',
        sectionIds: group.map(([i]) => venue.sections[i]?.id),
        ...(group[0]![1].name === 'Stalls' && { batches }),
      }),
    ),
  };
  const [event] = await Promise.all(
    [{ name, startsAt }, ...also].map(async (one) => {
      const more =
        one.name === name ? { moreDates: moreDates.map((date) => ({ startsAt: date })) } : {};
      const made = await post<{ id: string }>(api, '/v1/events', {
        startsAt,
        ...facts,
        ...more,
        ...one,
      });
      await post(api, `/v1/events/${made.id}/publish?dates=coming`);
      return made;
    }),
  );
  return {
    organizer: api,
    email,
    eventId: event!.id,
    slug,
    name,
    path: `/${slug}/events/${event!.id}`,
  };
};

/** Kataar decides something, as with `pnpm operator`. */
export const kataarDecides = async (...words: string[]): Promise<void> => {
  const answer = await fetch(OPERATOR_URL, { method: 'POST', body: JSON.stringify(words) });
  expect(answer.ok, await answer.text()).toBe(true);
};

/** The organizer lets sales open now, or at another time. */
export const openSales = async (
  { organizer, eventId }: Show,
  { waitingRoom, at = null }: { waitingRoom: boolean; at?: string | null },
): Promise<void> => {
  const answer = await organizer.put(`/v1/events/${eventId}/opening`, {
    data: { salesOpenAt: at, waitingRoom },
  });
  expect(answer.ok()).toBe(true);
};

/** What the gate tells everyone who waits. */
export const roomOf = async ({ organizer, eventId }: Show) =>
  (await (await organizer.get(`${GATE_URL}/rooms/${eventId}`)).json()) as Json<RoomView>;

/** What the organizer sees of the queue. */
export const queueOf = async ({ organizer, eventId }: Show) =>
  (await (await organizer.get(`/v1/events/${eventId}/room`)).json()) as RoomFigures;

/** The buyer goes to another tab, or comes back. */
export const lookAway = (page: Page, away: boolean) =>
  page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      // Up to the window too, as the browser's own
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    },
    away ? 'hidden' : 'visible',
  );

/** What this browser has kept of whoever is signed in. */
export const keptKeys = (page: Page) =>
  page.evaluate(() =>
    [localStorage, sessionStorage]
      .flatMap((kept) => Object.keys(kept))
      .filter((key) => key.startsWith('kataar:')),
  );

/** Lets the API answer, and changes what it said. */
export const rewrite = <Answer>(
  page: Page,
  url: string | RegExp,
  change: (answer: Answer) => unknown,
) =>
  page.route(url, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: change((await response.json()) as Answer) });
  });

/** The first question to this address is refused, and the ones after it go through. Says how many there were. */
export const refuseOnce = async (
  page: Page,
  url: string,
  status: number,
  json: object,
): Promise<() => number> => {
  let asked = 0;
  await page.route(url, (route) => {
    if (asked++ > 0) {
      return route.fallback();
    }
    const headers = {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-credentials': 'true',
    };
    return route.fulfill({ status, headers, json });
  });
  return () => asked;
};

/** Keeps every answer from these addresses back until the returned function is called. */
export const holdBack = async (page: Page, url: string | RegExp): Promise<() => void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(url, async (route) => {
    await promise;
    // Not `continue`: a test may also change this answer
    await route.fallback();
  });
  return resolve;
};

/**
 * Keeps the code of the page back, or only the files that have these words in them, until the returned function is called: a slow phone,
 * on which what the server drew is there long before it can answer. The page has to be opened with `waitUntil: 'commit'`.
 */
export const holdBackCode = async (page: Page, having = ''): Promise<() => void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(/\/_next\/static\/.+\.js/, async (route) => {
    const response = await route.fetch();
    const body = await response.text().catch(() => null);
    if (body === null) {
      return;
    } // the test was over first
    if (body.includes(having)) {
      await promise;
    }
    await route.fulfill({ response, body });
  });
  return resolve;
};

/**
 * Waits until the code behind something the server drew is there. Until then a page loses what is typed into it. Nothing on the
 * page shows this, so it is asked of React. Not needed for buttons with `answerPress`.
 */
export const canAnswer = (thing: Locator) =>
  expect
    .poll(() =>
      thing.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith('__reactProps')),
      ),
    )
    .toBe(true);

/** Types into the first field of a page that was just opened. */
export const fillWhenReady = async (field: Locator, text: string) => {
  await canAnswer(field);
  await field.fill(text);
};

/** Signs in on the page the browser is on, with the code from the email. */
export const signInWithCode = async (page: Page, email = uniqueEmail('buyer')): Promise<string> => {
  await fillWhenReady(page.getByRole('textbox', { name: /email/i }), email);
  await page.keyboard.press('Enter');
  await typeMailedCode(page, email);
  return email;
};

/** With "Sign in" at the top of a buyer's page, and back to that page. Answers with the email. */
export const signInFromHere = async (page: Page): Promise<string> => {
  const { pathname: from } = new URL(page.url());
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  const email = await signInWithCode(page);
  // Not a glob: the sign-in page's own address ends with this path too
  await page.waitForURL(({ pathname }) => pathname === from);
  // The page is loaded anew, and could lose a press until its code is there
  await canAnswer(page.getByRole('button', { name: 'Account' }));
  return email;
};

/** In a heading, which is where a page says what is going on. */
export const says = (page: Page, title: string | RegExp, timeout?: number) =>
  expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout });

/**
 * Lets time pass on the page, half a minute at a time, until it says so without being loaded again. Once is not enough: what the gate
 * said may be in the browser's cache for a real second, and a page that asks the API waits a moment by chance.
 */
export const saysInTime = (page: Page, title: string | RegExp) =>
  expect(async () => {
    await page.clock.fastForward(32_000);
    await says(page, title, 1_500);
  }).toPass({ timeout: 20_000 });

/** Signed in, on the page of an event whose sales open later. */
export const openEarly = async (page: Page, show: Show, signIn: string): Promise<void> => {
  await page.goto(show.path);
  await page.getByRole('link', { name: signIn }).click();
  await signInWithCode(page);
  await page.waitForURL(`**${show.path}`);
};

/** From the store to one of its events, signing in on the way. */
export const openEventSignedIn = async (page: Page, show: Show): Promise<void> => {
  await page.goto(`/${show.slug}`);
  await page
    .getByRole('link', { name: new RegExp(show.name) })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await signInFromHere(page);
};

/** On the page where a new organizer or team member starts an account. */
export const signUp = async (page: Page, email: string, name: string): Promise<void> => {
  await fillWhenReady(page.getByRole('textbox', { name: 'Your name' }), name);
  await page.getByRole('textbox', { name: 'Work email' }).fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, email);
};

/** On the page that asks for the code just mailed to `email`. */
export const typeMailedCode = async (page: Page, email: string): Promise<void> => {
  const codeField = page.getByRole('textbox', { name: /code/i }).first();
  await expect(codeField).toBeVisible();
  await codeField.fill(await freshCode(email));
};

/** Signs in as the organizer of a show and opens one of the dashboard's pages. */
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
export const popupOpened = async (page: Page): Promise<Locator> => {
  const popup = page.locator('.drop:not([data-exiting])');
  await expect(popup).toBeVisible();
  await popup.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  return popup;
};

/** Waits until what slides in stands still. On a busy machine a press lands where it was a moment before. */
export const standsStill = async (what: Locator): Promise<void> => {
  await expect(what).toBeVisible();
  await what.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
};

/** Opens the seats of "Stalls". */
export const openSeats = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Pick seats in Stalls' }).click();
  await standsStill(page.locator('dialog.sheet'));
};

/** Onto the ticket that was just bought. Until the page knows which one is new, its link leads to all of them. */
export const showNewTicket = async (page: Page): Promise<void> => {
  const link = page.getByRole('link', { name: 'Show ticket' });
  await expect(link).toHaveAttribute('href', /\/tickets\/./);
  await link.click();
};

/** The button of one of our lists. Its spoken name also has what is chosen. */
export const listNamed = (page: Page, name: string) =>
  page.getByRole('button').and(page.getByLabel(name, { exact: true }));

/** A word of Explore's title, which opens what it can be changed to. */
export const titleWord = (page: Page, words: string | RegExp) =>
  page.getByRole('heading', { level: 1 }).getByRole('button', { name: words });

/** Changes a word of that title, after typing `typed` in the box over its list if there is one. */
export const sayInTitle = async (
  page: Page,
  word: string,
  option: string,
  typed?: string,
): Promise<void> => {
  await titleWord(page, word).click();
  const popup = await popupOpened(page);
  if (typed) {
    await popup.getByRole('searchbox').fill(typed);
  }
  await popup.getByRole('option', { name: new RegExp(`^${option}`) }).click();
};

/** Picks from one of our own lists, after typing `word` in its search box if there is one. An option may say more than its name. */
export const choose = async (
  page: Page,
  list: string,
  option: string,
  word?: string,
): Promise<void> => {
  await listNamed(page, list).click();
  const popup = await popupOpened(page);
  if (word) {
    await page.getByRole('searchbox', { name: `Search: ${list}` }).fill(word);
  }
  await popup.getByRole('option', { name: new RegExp(`^${option}`) }).click();
};

/** Picks a day from our own calendar, which opens at the day that is chosen already, or at this month. */
export const chooseDay = async (
  page: Page,
  label: string,
  day: number,
  { nextMonth = false } = {},
): Promise<void> => {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  await popupOpened(page);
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

export const pickSeat = async (page: Page, row: string, number: number): Promise<void> => {
  await openSeats(page);
  await page.getByRole('gridcell', { name: new RegExp(`^Row ${row}, seat ${number}\\b`) }).click();
  await page.getByRole('button', { name: 'Hold 1 ticket' }).click();
};

export const holdSeat = async (page: Page, row: string, number: number): Promise<void> => {
  await pickSeat(page, row, number);
  await page.waitForURL('**/checkout/**');
};

/** From the event page to a paid ticket. Needs `fakeRazorpay` first. */
export const buySeat = async (page: Page, row: string, number: number): Promise<void> => {
  await holdSeat(page, row, number);
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
};

/**
 * Stands in for Razorpay's hosted script: opening the window pays the order at the fake provider and delivers its
 * signed webhook to the API, as Razorpay would. `closeFirst` makes the buyer close the first window without paying.
 * With `confirms: 'later'` the window says that it was paid, and the webhook waits for `confirm`.
 */
export const fakeRazorpay = async (
  page: Page,
  {
    closeFirst = false,
    confirms = 'at once',
  }: { closeFirst?: boolean; confirms?: 'at once' | 'later' } = {},
) => {
  const http = await request.newContext();
  let paid = '';
  const deliver = async (path: string) => {
    const delivery = await post<{ body: string; headers: Record<string, string> }>(
      http,
      `${FAKE_URL}/test/razorpay/orders/${paid}/${path}`,
    );
    const answer = await http.post(`${API_URL}/v1/webhooks/razorpay`, {
      data: Buffer.from(delivery.body),
      headers: delivery.headers,
    });
    expect(answer.ok()).toBe(true);
  };
  await page.exposeFunction('payAtFakeRazorpay', async (orderId: string) => {
    paid = orderId;
    if (confirms === 'at once') {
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
            if (closeNext) { closeNext = false; return this.options.modal.ondismiss(); }
            await window.payAtFakeRazorpay(this.options.order_id);
            this.options.handler();
          }
        };`,
    }),
  );
  return {
    confirm: () => deliver('pay'),
    /** What became of the newest refund of the order paid last, once Kataar has asked for it. */
    refundIs: (outcome: 'processed' | 'failed') =>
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

/** A picture as a camera would send it, drawn by the browser itself. */
export const pictureOf = async (page: Page, width: number, height: number) => {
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
