import { expect, test } from '@playwright/test';

test('a visitor names a show, buys a seat for it and holds the ticket', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Name your show' }).fill('Ghazal Under Stars');
  await page.getByRole('link', { name: 'Put it on sale' }).click();

  const seats = page.getByRole('group', { name: /Example seats for Ghazal Under Stars/ });
  const holdSeat = page.getByRole('button', { name: /^Hold 1 seat/ });
  const pay = page.getByRole('button', { name: /^Pay .* pretend money$/ });
  // The made-up buyers may take a picked seat first, as real ones would
  await expect(async () => {
    if (!(await holdSeat.isVisible())) await seats.locator('[data-state="free"]').first().click({ timeout: 1_000 });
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
