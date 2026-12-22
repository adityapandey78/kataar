import { randomUUID } from 'node:crypto';
import { type APIRequestContext, expect, type Page, request } from '@playwright/test';
import { API_URL, FAKE_URL, MAILPIT_URL, WEB_URL } from '@e2e/addresses';
import { theatre } from '@e2e/venues';

const uniqueEmail = (label: string) => `${label}-${randomUUID().slice(0, 8)}@example.test`;

/** The text of the newest mail to an address, once it has arrived. */
async function lastMailTo(email: string): Promise<string> {
  const mail = await request.newContext({ baseURL: MAILPIT_URL });
  let id: string | undefined;
  await expect
    .poll(async () => {
      const found = (await (await mail.get('/api/v1/search', { params: { query: `to:"${email}"` } })).json()) as { messages: { ID: string }[] };
      id = found.messages[0]?.ID;
      return id;
    })
    .toBeTruthy();
  const { Text } = (await (await mail.get(`/api/v1/message/${id}`)).json()) as { Text: string };
  await mail.dispose();
  return Text;
}

async function post<T>(api: APIRequestContext, path: string, data?: object): Promise<T> {
  const response = await api.post(path, data ? { data } : {});
  if (!response.ok()) throw new Error(`POST ${path} answered ${response.status()}: ${await response.text()}`);
  return (await response.json()) as T;
}

export interface Show {
  /** Calls the API as the organizer. */
  organizer: APIRequestContext;
  eventId: string;
  slug: string;
  name: string;
  path: string;
}

/** A new organizer with one event on sale. */
export async function showOnSale({ free = false, venue: { stage, sections } = theatre } = {}): Promise<Show> {
  const api = await request.newContext({ baseURL: API_URL, extraHTTPHeaders: { origin: WEB_URL } });
  const email = uniqueEmail('organizer');
  const slug = `show-${randomUUID().slice(0, 8)}`;
  await post(api, '/v1/auth/sign-up/email', { email, password: 'browser-test-password', name: 'Organizer' });
  const link = (await lastMailTo(email)).match(/https?:\/\/\S+/)?.[0] ?? '';
  await api.get(link, { maxRedirects: 0 });
  await post(api, '/v1/auth/organization/create', { name: 'Indie Nights', slug });
  const venue = await post<{ id: string; sections: { id: string; name: string }[] }>(api, '/v1/venues', {
    name: 'Rang Bhavan',
    timezone: 'Asia/Kolkata',
    stage,
    sections: sections.map(({ priceMinor: _price, ...section }) => section),
  });
  const name = 'Monsoon Sessions';
  const event = await post<{ id: string }>(api, '/v1/events', {
    venueId: venue.id,
    name,
    startsAt: '2030-01-15T14:30:00.000Z',
    ticketTypes: [...Map.groupBy(sections.entries(), ([, { priceMinor }]) => priceMinor)].map(([priceMinor, group]) => ({
      name: group.length > 1 ? `Tier ${priceMinor}` : group[0]![1].name,
      priceMinor: free ? 0 : priceMinor,
      currency: 'INR',
      sectionIds: group.map(([i]) => venue.sections[i]?.id),
    })),
  });
  await post(api, `/v1/events/${event.id}/publish`);
  return { organizer: api, eventId: event.id, slug, name, path: `/${slug}/events/${event.id}` };
}

/** Signs in on the page the browser is on, with the code from the email. */
export async function signInWithCode(page: Page, email = uniqueEmail('buyer')): Promise<string> {
  await page.getByRole('textbox', { name: /email/i }).fill(email);
  await page.keyboard.press('Enter');
  const codeField = page.getByRole('textbox', { name: /code/i }).first();
  await expect(codeField).toBeVisible();
  const code = (await lastMailTo(email)).match(/\b\d{8}\b/)?.[0] ?? '';
  await codeField.fill(code);
  return email;
}

/**
 * Stands in for Razorpay's hosted script: opening the window pays the order at the fake provider and delivers its
 * signed webhook to the API, as Razorpay would. `closeFirst` makes the buyer close the first window without paying.
 */
export async function fakeRazorpay(page: Page, { closeFirst = false } = {}): Promise<void> {
  const http = await request.newContext();
  await page.exposeFunction('payAtFakeRazorpay', async (orderId: string) => {
    const delivery = await post<{ body: string; headers: Record<string, string> }>(http, `${FAKE_URL}/test/razorpay/orders/${orderId}/pay`);
    const answer = await http.post(`${API_URL}/v1/webhooks/razorpay`, { data: Buffer.from(delivery.body), headers: delivery.headers });
    expect(answer.ok()).toBe(true);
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
}
