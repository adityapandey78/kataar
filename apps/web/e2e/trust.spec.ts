import { expect, test } from '@playwright/test';
import { API_URL } from '@e2e/addresses';
import {
  buySeat,
  canAnswer,
  fakeRazorpay,
  kataarDecides,
  openDashboard,
  openEventSignedIn,
  showOnSale,
} from '@e2e/support';

// Who Explore shows, and what happens when something about an event is wrong

const WHY = 'The venue does not know about this event.';

test('anybody can report an event, and nothing typed is lost when it does not go out', async ({
  page,
}) => {
  const show = await showOnSale();
  await page.goto(show.path);
  const open = page.getByRole('button', { name: 'Report this event' });
  await canAnswer(open);
  await open.click();
  const sheet = page.getByRole('dialog', { name: 'What is wrong with it?' });
  const send = sheet.getByRole('button', { name: 'Send report' });
  await send.click();
  await expect(sheet.getByText('Choose what is wrong.')).toBeVisible();
  await expect(sheet.getByRole('radio').first()).toBeFocused();

  await sheet.getByRole('radio', { name: /^It is not real/ }).check();
  await sheet
    .getByRole('textbox', { name: 'What did you see?' })
    .fill('The hall is closed that week.');
  // Out of the sheet and back in, everything is as it was
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();

  const reports = `${API_URL}/v1/store/${show.slug}/events/${show.eventId}/reports`;
  await page.route(reports, (route) =>
    route.request().method() === 'POST' ? route.abort() : route.fallback(),
  );
  await send.click();
  await expect(sheet.getByRole('alert')).toContainText('Send it again: two are better than none.');
  await page.unroute(reports);
  await expect(sheet.getByRole('textbox', { name: 'What did you see?' })).toHaveValue(
    'The hall is closed that week.',
  );
  await expect(sheet.getByRole('radio', { name: /^It is not real/ })).toBeChecked();
  await send.click();

  const thanks = page.getByRole('dialog', { name: 'Thank you. A person reads this.' });
  await expect(thanks.getByText('You left no email, so we cannot write back.')).toBeVisible();
  await thanks.getByRole('button', { name: 'Close' }).click();
  await expect(open).toBeFocused();
  await open.click();
  await expect(sheet.getByRole('radio', { checked: true })).toHaveCount(0);
});

test('a stopped event sells nothing, accuses nobody, and tells whoever has a ticket what happens to it', async ({
  page,
  browser,
}) => {
  const show = await showOnSale({ city: 'Pune' });
  await fakeRazorpay(page);
  await openEventSignedIn(page, show);
  await buySeat(page, 'B', 2);
  await kataarDecides('stop', show.eventId, WHY);

  await page.goto(show.path);
  await expect(page.getByRole('heading', { name: 'We are checking this event' })).toBeVisible();
  await expect(page.getByText(/^You have 1 ticket\..*We write to buyer-/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'My tickets' }).last()).toBeVisible();

  const stranger = await browser.newPage();
  await stranger.goto(show.path);
  await expect(
    stranger.getByRole('heading', { name: 'You cannot buy tickets here right now' }),
  ).toBeVisible();
  await expect(stranger.getByRole('link', { name: "See what's on in Pune" })).toBeVisible();
  await expect(stranger.getByRole('heading', { name: 'Choose your place' })).toBeHidden();
  await expect(stranger.locator('body')).not.toContainText(WHY);
  await stranger.close();

  await kataarDecides('open', show.eventId);
  await page.reload();
  await expect(page.getByText('You are going')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose your place' })).toBeVisible();
});

test('an organizer reads where their event stands with Explore, and what they can do about it', async ({
  page,
}) => {
  const show = await showOnSale({ unchecked: true });
  const address = `/shows/${show.eventId}`;
  await openDashboard(page, show, address);
  const explore = page.getByRole('region', { name: 'Explore' });
  await expect(explore).toContainText('We are checking your store');

  await explore.getByRole('button', { name: 'Take it off Explore' }).click();
  await expect(explore).toContainText('Not on Explore, because you chose so');
  await explore.getByRole('button', { name: 'Show it on Explore' }).click();
  await expect(explore).toContainText('We are checking your store');

  await kataarDecides('not-yet', show.slug, 'Nobody answered the phone.');
  await page.goto('/dashboard');
  await expect(page.getByText('Your store is not on Explore yet')).toBeVisible();
  await expect(page.getByText(/^Nobody answered the phone\. Answer our email/)).toBeVisible();

  await kataarDecides('off-explore', show.eventId, WHY);
  await page.goto(`/dashboard${address}`);
  await expect(explore).toContainText(WHY);
  // Their own wish changes nothing while Kataar keeps it off
  await expect(explore.getByRole('button')).toHaveCount(0);

  await kataarDecides('stop', show.eventId, 'The artist does not know about it.');
  await page.reload();
  await expect(page.getByText('Sales stopped by Kataar', { exact: true })).toBeVisible();
  await expect(page.getByText(/^The artist does not know about it\./)).toBeVisible();
  await expect(page.getByRole('button', { name: /(Close|Reopen) sales/ })).toHaveCount(0);
  await page.goto('/dashboard');
  await expect(page.getByText(`Sales of ${show.name} are stopped by Kataar`)).toBeVisible();
});
