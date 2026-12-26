import { expect, type Page, test } from '@playwright/test';

const enter = async (page: Page, side: 'buyer' | 'organizer', next = '') => {
  await page.goto(`/demo/${side}${next && `?next=${encodeURIComponent(next)}`}`);
  await page.getByRole('dialog').getByRole('button').click();
  await expect(page.getByRole('dialog')).toBeHidden();
};

test('a visitor is told once for each side that nothing is real, and can read it again', async ({
  page,
}) => {
  const response = await page.goto('/demo/buyer');
  // Made-up events have no place in a search engine
  expect(response?.headers()['x-robots-tag']).toBe('noindex');
  await expect(page).toHaveURL('/explore');
  const popup = page.getByRole('dialog', { name: 'Our servers are still in the queue' });
  await expect(popup.getByRole('button', { name: 'Look around' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popup).toBeHidden();

  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Demo' })).toContainText('no real money');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(popup).toBeHidden();
  await page.getByRole('button', { name: 'About' }).click();
  await expect(popup).toBeVisible();

  await page.goto('/demo/organizer');
  await expect(page).toHaveURL('/dashboard');
  await expect(
    page.getByRole('dialog', { name: 'Sales are excellent, and made up' }),
  ).toBeVisible();
});

test('the strip at the top goes when somebody closes it, and stays away on the next pages', async ({
  page,
}) => {
  await enter(page, 'buyer');
  const strip = page.getByRole('complementary', { name: 'Demo' });
  await strip.getByRole('button', { name: 'Hide this strip' }).click();
  await expect(strip).toBeHidden();
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(strip).toBeHidden();
  // Whoever comes back another day is told again
  await page.context().clearCookies({ name: 'kataar-demo-strip-closed' });
  await page.reload();
  await expect(strip).toBeVisible();
});

test('the first page has a door for each side, and only a press opens it', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect((await page.context().cookies()).map(({ name }) => name)).not.toContain(
    'kataar-demo-side',
  );
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: 'Enter as Meera, demo organizer' }).click();
  await expect(page).toHaveURL('/dashboard');
  await page.goto('/');
  await page.getByRole('link', { name: 'Enter as Asha, demo buyer' }).click();
  await expect(page).toHaveURL('/explore');
});

test('a door leads on to a page of its side, and to no other website', async ({ page }) => {
  await enter(page, 'buyer', '/explore/comedy');
  await expect(page).toHaveURL('/explore/comedy');
  await page.goto(`/demo/buyer?next=${encodeURIComponent('https://example.com/explore')}`);
  await expect(page).toHaveURL('/explore');
  await page.goto('/rang-bhavan/sign-in?next=%2Frang-bhavan%2Ftickets');
  await expect(page).toHaveURL(/\/rang-bhavan\/tickets$/);
  await page.goto('/demo/nobody');
  await expect(page.getByRole('heading', { name: 'What brings you here?' })).toBeVisible();
});

test('a buyer waits in the queue, picks a seat, pays with pretend money and has the ticket', async ({
  page,
}) => {
  await enter(page, 'buyer');
  await page.goto('/explore?q=One%20Night%2C%20No%20Encore');
  await page
    .getByRole('link', { name: /One Night, No Encore/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await page.getByRole('button', { name: /^Pick seats/ }).click({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Find a free seat' }).click();
  await page.locator('[role=gridcell]:not([aria-disabled=true])').first().click();
  await page.getByRole('button', { name: /^Hold/ }).click();
  await expect(page).toHaveURL(/\/checkout\//);
  await page.getByRole('button', { name: /^Pay/ }).click();
  const payment = page.getByRole('dialog', { name: 'Test payment' });
  await expect(payment).toContainText('Pretend money. Keep yours.');
  await payment.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'You are in' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('exactly 500 were sold')).toBeVisible();
  await page.getByRole('link', { name: 'Show ticket' }).click();
  await expect(page.getByText('One Night, No Encore').first()).toBeVisible();
  await expect(page).toHaveURL(/\/tickets\//);
});

test('an organizer refunds an order, and the money is right again', async ({ page }) => {
  await enter(page, 'organizer', '/dashboard/money');
  const refunded = page.getByRole('button', { name: /^Refunded/ });
  const before = await refunded.textContent();
  await page.goto('/dashboard/orders?status=sold');
  await page
    .getByRole('link', { name: /Midnight Qawwali/ })
    .first()
    .click();
  await page.getByRole('button', { name: /^Refund/ }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /^Refund/ })
    .click();
  await expect(page.getByText('exactly 500 were sold')).toBeVisible();
  await page.goto('/dashboard/money');
  await expect(refunded).toBeVisible();
  await expect(refunded).not.toHaveText(before!);
});

test('what the demo cannot do is said in our words, and changes nothing', async ({ page }) => {
  await enter(page, 'organizer', '/dashboard/settings/organization');
  await page.getByLabel('Name', { exact: true }).fill('Somebody Else Presents');
  await page.getByRole('button', { name: 'Save' }).first().click();
  await expect(
    page.getByText('That needs a real server, and ours are still in the queue.').first(),
  ).toBeVisible();
});
