import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import {
  buySeat,
  choose,
  chooseDay,
  fakeRazorpay,
  openDashboard,
  openEventSignedIn,
  signInFromHere,
  showOnSale,
} from '@e2e/support';

// What a listing still misses, and what Explore does for an event

const check = (page: Page, done: string) => page.getByRole('region', { name: done });

test('an organizer answers what the listing of an event on sale still misses, without leaving its page', async ({
  page,
}) => {
  const show = await showOnSale({ type: 'indie-and-rock', guessedEnd: '2030-01-15T17:30:00.000Z' });
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(check(page, '1 of 7 done')).toContainText('Nothing here stops you from selling.');

  // Our guess was wrong
  await expect(page.getByText('We guessed that it ends at 11:00 pm. Is that right?')).toBeVisible();
  await page.getByRole('button', { name: 'It ends at another time' }).click();
  await choose(page, 'Ends at', '10:30 pm');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Saved: when Monsoon Sessions ends');
  // The question is gone, and the keyboard is at what is left of them
  await expect(page.getByRole('heading', { name: '2 of 7 done' })).toBeFocused();
  await expect(page.getByText(/^We guessed/)).toHaveCount(0);

  await page.getByRole('button', { name: 'All ages may come' }).press('Enter');
  await expect(page.getByRole('heading', { name: '3 of 7 done' })).toBeFocused();

  // The others open the form they belong to, with the keyboard in it
  await page.getByRole('button', { name: 'Write about it' }).click();
  const about = page.getByRole('textbox', { name: 'About, optional' });
  await expect(about).toBeFocused();
  await about.fill('Two hours');
  // Asked for again, it is still open, and nothing typed is lost
  await page.getByRole('button', { name: 'Write about it' }).click();
  await expect(about).toBeFocused();
  await expect(about).toHaveValue('Two hours');
  await about.fill(
    'Two hours of songs about rain, by five people who have never agreed on one. Bring a dry shirt, and somebody who sings.',
  );
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(about).toHaveCount(0); // saved, so there is one Save again
  await page.getByRole('button', { name: 'Choose the language' }).click();
  await expect(page.getByRole('textbox', { name: 'Youngest age' })).toBeFocused();
  await expect(page.getByRole('checkbox', { name: 'All ages may come' })).toBeChecked();
  await page.getByRole('group', { name: 'In which language?' }).getByText('Kashmiri').click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  const left = check(page, '5 of 7 done');
  await expect(left.getByRole('listitem')).toHaveText([/^Poster/, /^Address/]);
  await left.getByText('What is done').click();
  for (const answer of ['Ends 10:30 pm', 'All ages', 'Kashmiri']) {
    await expect(left.getByText(answer, { exact: true })).toBeVisible();
  }
  await left.getByRole('button', { name: 'Add a poster' }).click();
  await expect(page.getByLabel('Poster, optional')).toBeFocused();
  await left.getByRole('link', { name: 'Add the address' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rang Bhavan' })).toBeVisible();
});

test('the check stands before the button that puts an event on sale, and stops nobody', async ({
  page,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows/new');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('textbox', { name: 'Event name' }).fill('Two Rivers');
  await choose(page, 'What is it?', 'Music festival', 'music fest');
  await chooseDay(page, 'Date', 15, { nextMonth: true });
  await choose(page, 'Start time', '7:30 pm');
  await goOn.click();
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();

  await expect(check(page, '1 of 7 done')).toContainText(
    'We guessed that it ends at 10:30 pm. Is that right?',
  );
  // With the keyboard, which would be nowhere once the question has gone
  await page.getByRole('button', { name: 'Yes, that is right' }).press('Enter');
  await expect(page.getByRole('heading', { name: '2 of 7 done' })).toBeFocused();
  await page.getByRole('button', { name: 'All ages may come' }).press('Enter');
  await expect(page.getByRole('heading', { name: '3 of 7 done' })).toBeFocused();
  // What was typed stays here: the venue opens next to it
  await expect(page.getByRole('link', { name: 'Add the address (new tab)' })).toHaveAttribute(
    'target',
    '_blank',
  );

  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  await expect(check(page, '3 of 7 done')).toBeVisible();
  // A draft is changed in its form
  await page.getByRole('link', { name: 'Choose the language' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Your event' })).toBeVisible();
});

test('an organizer reads how many of their buyers came from Explore', async ({ page, browser }) => {
  const city = `Town ${randomUUID().slice(0, 8)}`;
  const show = await showOnSale({ type: 'indie-and-rock', city });
  await fakeRazorpay(page);
  // The API keeps an answer for some seconds, and another test may just have asked for the same page
  const explore = `/explore?${new URLSearchParams({ city })}`;
  await expect
    .poll(async () => (await page.request.get(explore)).text(), { timeout: 20_000 })
    .toContain(show.eventId);
  await page.goto(explore);
  await page
    .getByRole('link', { name: new RegExp(show.name) })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: show.name })).toBeVisible();
  await signInFromHere(page);
  await buySeat(page, 'B', 2);

  // Somebody else has the link from a friend
  const friend = await browser.newPage();
  await fakeRazorpay(friend);
  await openEventSignedIn(friend, show);
  await buySeat(friend, 'B', 3);
  await friend.close();

  const theirs = await browser.newPage();
  await openDashboard(theirs, show, `/shows/${show.eventId}`);
  const panel = theirs.getByRole('region', { name: 'Explore' });
  await expect(panel).toContainText(`Buyers find it under Music and ${city}.`);
  await expect(panel).toContainText('1 of 2 tickets sold began on Explore.');
  await theirs.goto('/dashboard/shows');
  await expect(theirs.getByRole('link', { name: new RegExp(`^${show.name}`) })).toContainText(
    'On Explore',
  );
  await theirs.close();
});
