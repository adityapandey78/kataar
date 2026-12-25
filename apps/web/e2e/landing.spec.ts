import { expect, type Page, test } from '@playwright/test';
import {
  fillWhenReady,
  showOnSale,
  signInWithCode,
  signUp,
  typeMailedCode,
  uniqueEmail,
} from '@e2e/support';

/** The first page for organizers, with the name of their event typed in. */
const openOrganizers = async (page: Page) => {
  await page.goto('/organizers');
  await fillWhenReady(page.getByRole('textbox', { name: 'Name your event' }), 'Ghazal Under Stars');
};

test('an organizer to be names an event, buys a seat for it and holds the ticket', async ({
  page,
}) => {
  await openOrganizers(page);
  await page.getByRole('link', { name: 'See a sale' }).click();

  const seats = page.getByRole('group', { name: /Example seats for Ghazal Under Stars/ });
  const holdSeat = page.getByRole('button', { name: /^Hold 1 seat/ });
  const pay = page.getByRole('button', { name: /^Pay .* pretend money$/ });
  // The made-up buyers may take a picked seat first, as real ones would
  await expect(async () => {
    if (!(await holdSeat.isVisible())) {
      await seats.locator('[data-state="free"]').first().click({ timeout: 1_000 });
    }
    await holdSeat.click({ timeout: 500 });
    await expect(pay).toBeVisible({ timeout: 500 });
  }).toPass();
  await pay.click();
  await page.getByRole('link', { name: 'See your ticket' }).click();
  await expect(page.locator('#ticket').getByText('Ghazal Under Stars')).toBeVisible();

  await page.getByRole('button', { name: 'Take a screenshot' }).click();
  await page.getByRole('button', { name: 'Skip to the next code' }).click();
  await expect(page.getByText('Your screenshot no longer works.')).toBeVisible();
});

test('the name typed on the first page is in the form once there is a store', async ({ page }) => {
  await openOrganizers(page);
  await page.getByRole('link', { name: 'Open your store' }).first().click();
  const email = uniqueEmail('owner');
  await signUp(page, email, 'Asha Rao');
  await page.waitForURL('**/welcome');
  await page.getByRole('textbox', { name: 'Organization name' }).fill('The Back Room');
  await page
    .getByRole('textbox', { name: 'Store address' })
    .fill(`back-room-${email.split(/[-@]/)[1]}`);
  await page.getByRole('button', { name: 'Open the store' }).click();
  await page.waitForURL('**/dashboard');

  await page.goto('/dashboard/shows/new');
  const name = page.getByRole('textbox', { name: 'Event name' });
  await expect(name).toHaveValue('Ghazal Under Stars');
  // The next event is another one
  await page.reload();
  await expect(name).toHaveValue('');
});

test('a buyer says so on the first page, and lands among the events', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'What brings you here?' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Continue as a buyer' }).click();
  await page.waitForURL('**/sign-in**');
  const email = await signInWithCode(page);
  await page.waitForURL('**/explore');
  // Nothing of the organizers' side
  await expect(page.getByRole('link', { name: /create event/i })).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /tickets$/i })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'No tickets yet' })).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: `Continue as ${email}` }).click();
  await page.waitForURL('**/explore');
});

test('an organizer says so on the first page, and lands in their office', async ({ page }) => {
  const show = await showOnSale();
  await page.goto('/');
  await page.getByRole('link', { name: 'Continue as an organizer' }).click();
  await page.waitForURL('**/login**');
  await page.getByRole('textbox', { name: 'Email' }).fill(show.email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await typeMailedCode(page, show.email);
  await page.waitForURL('**/dashboard');
  await page.goto('/');
  await page.getByRole('link', { name: 'Open Indie Nights' }).click();
  await page.waitForURL('**/dashboard');
});
