import { expect, test } from '@playwright/test';
import { waitUntilInteractive, openDashboard, createShowOnSale } from '@e2e/support';

test('a wrong field says so under itself, until it is right', async ({ page }) => {
  await openDashboard(page, await createShowOnSale(), '/team');
  const email = page.getByRole('textbox', { name: 'Email' });
  await email.fill('asdxcv');
  // Whether the browser would have drawn its own box over the page
  await page.evaluate(() =>
    document.addEventListener(
      'invalid',
      (event) =>
        setTimeout(() => (document.documentElement.dataset.box = String(!event.defaultPrevented))),
      true,
    ),
  );
  const button = page.getByRole('button', { name: 'Send invitation' });
  await button.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAccessibleDescription('Add an @, as in asha@example.com.');
  await expect(page.locator('html')).toHaveAttribute('data-box', 'false');
  // In the page and not on the screen, which a phone scrolls while somebody types
  const place = () => button.evaluate((element) => element.getBoundingClientRect().top + scrollY);
  const before = await place();
  await email.press('End');
  await email.pressSequentially('@');
  await expect(email).not.toHaveAttribute('aria-invalid');
  await expect(email).toHaveAccessibleDescription('');
  expect(await place()).toBe(before);
});

test('several wrong fields say so at once, and the first has the keyboard', async ({ page }) => {
  await page.goto('/signup');
  const button = page.getByRole('button', { name: 'Email me a code' });
  await waitUntilInteractive(button);
  await button.click();
  await expect(page.getByRole('textbox', { name: 'Your name' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveAccessibleDescription(
    'Fill this in first.',
  );
  await expect(page.getByRole('textbox', { name: 'Work email' })).toHaveAccessibleDescription(
    'Type the email first.',
  );
});
