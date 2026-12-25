import { expect, type Page, test } from '@playwright/test';
import type { Json, ShowDates } from '@kataar/shared';
import { API_URL } from '@e2e/addresses';
import { type Show, showOnSale, signInWithCode } from '@e2e/support';
import { theatre } from '@e2e/venues';

/** Tuesdays at 8 pm in India. */
const TUESDAYS = ['2030-01-15T14:30:00.000Z', '2030-01-22T14:30:00.000Z', '2030-01-29T14:30:00.000Z'];
const [, SECOND, THIRD] = TUESDAYS;

const weekly = (more: Parameters<typeof showOnSale>[0] = {}) => showOnSale({ free: true, name: 'Fort Trek', category: 'outdoors', type: 'treks', startsAt: TUESDAYS[0], moreDates: TUESDAYS.slice(1), ...more });
const datesOf = async ({ organizer, eventId }: Show) => ((await (await organizer.get(`/v1/events/${eventId}/dates`)).json()) as Json<ShowDates>).shows;
const dateTicket = (page: Page, day: string) => page.getByRole('group', { name: 'Choose your Tuesday' }).getByRole('radio', { name: new RegExp(`^Tue ${day} Jan`) });
const floorOf = async ({ organizer, eventId }: Show) => {
  const { sections } = (await (await organizer.get(`/v1/events/${eventId}/sales`)).json()) as { sections: { id: string; name: string }[] };
  return sections.find(({ name }) => name === 'Floor')!.id;
};
/** One more place on the floor. */
const onFloor = (page: Page) => page.getByRole('group', { name: 'Tickets for Floor' }).getByRole('button', { name: 'One more' });
/** The organizer keeps places of the floor for themselves. */
const keep = async (show: Show, eventId: string, quantity: number) => {
  const sectionId = await floorOf(show);
  for (let left = quantity; left > 0; left -= 10) {
    const hold = await show.organizer.post(`/v1/events/${eventId}/holds`, { data: { seatIds: [], generalAdmission: [{ sectionId, quantity: Math.min(left, 10) }] } });
    expect(hold.ok(), await hold.text()).toBe(true);
  }
};

test('a weekly event is one card, and its page sells the date that somebody chooses', async ({ page }) => {
  const show = await weekly({ city: 'Lonavala' });
  await page.goto(`/explore?q=${encodeURIComponent('fort trek lonavala')}`);
  const card = page.getByRole('link', { name: /Fort Trek/ }).filter({ hasText: 'and 2 more dates' });
  await expect(card.first()).toBeVisible();

  await page.goto(`/${show.slug}`);
  await expect(page.getByText('and 2 more dates').first()).toBeVisible();
  await page.goto(show.path);
  await expect(dateTicket(page, '15')).toBeChecked();
  await expect(page.getByText('Tue 15 Jan 2030')).toBeVisible();
  await page.getByRole('link', { name: 'Sign in to choose' }).click();
  await signInWithCode(page);

  await onFloor(page).click();
  await onFloor(page).click();
  await dateTicket(page, '22').check({ force: true });
  const [, second] = await datesOf(show);
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await page.waitForURL(`/${show.slug}/events/${second!.id}`);
  // What was picked goes along
  await page.getByRole('button', { name: /^Hold 2 tickets/ }).click();
  await page.waitForURL('**/checkout/**');
  await page.getByRole('button', { name: 'Get tickets' }).click();
  await expect(page.getByRole('link', { name: 'Show ticket' })).toBeVisible();
  const sold = (await datesOf(show)).map(({ startsAt, sold: tickets }) => [startsAt, tickets]);
  expect(sold).toEqual([[TUESDAYS[0], 0], [SECOND, 2], [THIRD, 0]]);
});

test('the arrow keys go from date to date, and the keyboard stays where it is', async ({ page }) => {
  const show = await weekly();
  await page.goto(show.path);
  await dateTicket(page, '15').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(dateTicket(page, '22')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Tue 29 Jan 2030')).toBeVisible();
  await expect(dateTicket(page, '29')).toBeFocused();
});

test('says when another date has fewer places than were picked', async ({ page }) => {
  const show = await weekly();
  const [, second] = await datesOf(show);
  await keep(show, second!.id, 99);
  await page.goto(show.path);
  await page.getByRole('link', { name: 'Sign in to choose' }).click();
  await signInWithCode(page);
  for (let i = 0; i < 3; i++) await onFloor(page).click();
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan has fewer places left')).toBeVisible();
  await expect(page.getByText('1 of your 3 places is still picked. Choose others, or another date.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hold 1 ticket/ })).toBeVisible();
});

test('a date that does not load leaves the page as it was, and can be pressed again', async ({ page }) => {
  const show = await weekly();
  const [, second] = await datesOf(show);
  const address = `${API_URL}/v1/store/${show.slug}/events/${second!.id}`;
  await page.goto(show.path);
  await page.route(address, (route) => route.abort());
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('That date did not load. This is still Tue 15 Jan').first()).toBeVisible();
  await expect(dateTicket(page, '15')).toBeChecked();
  await page.unroute(address);
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
});

test('the link of a series leads to the next date with places, and past those that are gone', async ({ page }) => {
  const show = await weekly({ venue: { sections: theatre.sections.filter(({ name }) => name === 'Floor') } });
  const [first, second] = await datesOf(show);
  await keep(show, first!.id, 100);
  await page.goto(`/${show.slug}/series/${show.eventId}`);
  await page.waitForURL(`/${show.slug}/events/${second!.id}`);
  await expect(dateTicket(page, '15')).toHaveAccessibleName(/Sold out/);
});

test('two times on one day are chosen after the date, and a pass stands under the dates', async ({ page }) => {
  const show = await weekly({ startsAt: '2030-01-15T05:30:00.000Z', moreDates: ['2030-01-15T14:30:00.000Z', '2030-01-22T05:30:00.000Z'] });
  const setup = (await (await show.organizer.get(`/v1/events/${show.eventId}`)).json()) as { venueId: string; ticketTypes: { name: string; currency: string; sectionIds: string[] }[] };
  const ticketTypes = setup.ticketTypes.map(({ name, currency, sectionIds }) => ({ name, currency, sectionIds, priceMinor: 120_000 }));
  const pass = (await (await show.organizer.post('/v1/events', { data: { venueId: setup.venueId, name: 'All three treks', passFor: show.eventId, startsAt: '2030-01-15T05:30:00.000Z', endsAt: '2030-01-22T09:30:00.000Z', ticketTypes } })).json()) as { id: string };
  expect((await show.organizer.post(`/v1/events/${pass.id}/publish`)).ok()).toBe(true);

  await page.goto(show.path);
  const times = page.getByRole('group', { name: 'Choose a time' });
  await expect(times.getByRole('radio', { name: '11:00 am' })).toBeChecked();
  await times.getByRole('radio', { name: '8:00 pm' }).check({ force: true });
  await expect(page.getByText('Tue 15 Jan 2030')).toBeVisible();
  await expect(times.getByRole('radio', { name: '8:00 pm' })).toBeChecked();
  await dateTicket(page, '22').check({ force: true });
  await expect(page.getByText('Tue 22 Jan 2030')).toBeVisible();
  await expect(times).toHaveCount(0);

  await page.getByRole('link', { name: /All three treks/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'All three treks' })).toBeVisible();
  await expect(page.getByRole('link', { name: /All three treks/ })).toHaveAttribute('aria-current', 'page');
  await dateTicket(page, '15').check({ force: true });
  await expect(page.getByRole('heading', { level: 1, name: 'Fort Trek' })).toBeVisible();
});
