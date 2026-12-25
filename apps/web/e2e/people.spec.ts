import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import type { EventPeople, EventSetup, Json, PictureFile } from '@kataar/shared';
import {
  choose,
  chooseDay,
  fillWhenReady,
  holdBack,
  openDashboard,
  pictureOf,
  type Show,
  showOnSale,
} from '@e2e/support';

type Setup = Json<EventSetup>;
const setupOf = async ({ organizer }: Show, eventId: string) =>
  (await (await organizer.get(`/v1/events/${eventId}`)).json()) as Setup;
const nameFields = (page: Page) =>
  page
    .getByRole('group', { name: 'Who is on stage?' })
    .getByRole('textbox', { name: 'Name', exact: true });
const namesIn = async (page: Page) =>
  Promise.all((await nameFields(page).all()).map((field) => field.inputValue()));
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** Another event of the same organizer, which nobody else has seen yet. */
const draftLike = async (show: Show): Promise<string> => {
  const { venueId, startsAt, ticketTypes } = await setupOf(show, show.eventId);
  const types = ticketTypes.map(({ name, priceMinor, currency, sectionIds }) => ({
    name,
    priceMinor,
    currency,
    sectionIds,
  }));
  const made = await show.organizer.post('/v1/events', {
    data: { name: 'Raga Weekend', type: 'indian-classical', venueId, startsAt, ticketTypes: types },
  });
  return ((await made.json()) as { id: string }).id;
};

const putPeople = async (
  { organizer, eventId }: Show,
  people: { performers: object[]; sponsors: object[] },
): Promise<void> => {
  expect((await organizer.put(`/v1/events/${eventId}/people`, { data: people })).ok()).toBe(true);
};

test('an organizer names who is on stage with the keyboard alone, in the order of the bill, and sees it before it goes on sale', async ({
  page,
}) => {
  const show = await showOnSale();
  const draft = await draftLike(show);
  await page.setViewportSize({ width: 360, height: 780 });
  await openDashboard(page, show, `/shows/${draft}/edit`);
  const add = page.getByRole('button', { name: 'Add a performer' });

  for (const name of ['Arjun Rao', 'Meera', 'Tara']) {
    await add.focus();
    await page.keyboard.press('Enter');
    await expect(nameFields(page).last()).toBeFocused();
    await page.keyboard.type(name);
  }
  expect(await fits(page)).toBe(true);
  await expect(
    page.getByText(/^Add only names and pictures you have permission to use/),
  ).toBeVisible();

  // The button keeps the keyboard, so one press more moves it one place more
  const up = page.getByRole('button', { name: 'Move Tara up' });
  await up.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => namesIn(page)).toEqual(['Arjun Rao', 'Tara', 'Meera']);
  await expect(page.getByText('Tara: 2 of 3')).toBeAttached();
  await expect(up).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => namesIn(page)).toEqual(['Tara', 'Arjun Rao', 'Meera']);
  await expect(up).toBeFocused();
  // At the end of the list it does nothing, and still has the keyboard
  await page.keyboard.press('Enter');
  await expect.poll(() => namesIn(page)).toEqual(['Tara', 'Arjun Rao', 'Meera']);
  await expect(up).toBeFocused();
  const down = page.getByRole('button', { name: 'Move Tara down' });
  await down.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => namesIn(page)).toEqual(['Arjun Rao', 'Tara', 'Meera']);
  await expect(down).toBeFocused();

  await page.getByRole('button', { name: 'Remove Tara' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => namesIn(page)).toEqual(['Arjun Rao', 'Meera']);
  await expect(add).toBeFocused();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => namesIn(page)).toEqual(['Arjun Rao', 'Tara', 'Meera']);

  // Twice the same is a mistake, and the form says so where it was typed
  await nameFields(page).last().fill('tara');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Two fields say the same name.')).toBeVisible();
  await expect(nameFields(page).last()).toBeFocused();
  await nameFields(page).last().fill('Meera');
  await page.getByRole('textbox', { name: 'What they do, optional' }).first().fill('Sitar');
  await page.getByRole('button', { name: 'Add a sponsor' }).click();
  await page
    .getByRole('group', { name: 'Who supports it?' })
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Chai Point & Sons');
  for (const step of ['Where is it?', 'What does it cost?', 'Ready?']) {
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 2, name: step })).toBeVisible();
  }
  await expect(page.getByText('Arjun Rao (Sitar), Tara, Meera')).toBeVisible();
  await expect(page.getByText('Chai Point & Sons')).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/shows/${draft}$`));
  expect(await setupOf(show, draft)).toMatchObject({
    performers: [
      { name: 'Arjun Rao', role: 'Sitar', picture: null },
      { name: 'Tara' },
      { name: 'Meera' },
    ],
    sponsors: [{ name: 'Chai Point & Sons', link: null }],
  });
});

test('the bill changes while tickets are sold, and buyers see the names, the pictures and who supports it', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await putPeople(show, { performers: [{ name: 'Meera' }], sponsors: [] });
  const { performers: before } = await setupOf(show, show.eventId);
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Change who is on stage and who supports it' }).click();
  await expect(nameFields(page)).toBeFocused();

  await page.getByRole('button', { name: 'Add a performer' }).click();
  await nameFields(page).last().fill('Arjun Rao');
  await page.getByRole('textbox', { name: 'What they do, optional' }).last().fill('Sitar');
  const save = page.getByRole('button', { name: 'Save' });
  const letThrough = await holdBack(page, '**/uploads/**');
  await page
    .getByLabel('Picture, optional')
    .last()
    .setInputFiles(await pictureOf(page, 800, 1000));
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  // Saved now, the picture would be missing
  await expect(save).toBeDisabled();
  letThrough();
  await expect(page.getByRole('button', { name: 'Take the picture away' })).toBeVisible();
  await page.getByRole('button', { name: 'Move Arjun Rao up' }).click();

  await page.getByRole('button', { name: 'Add a sponsor' }).click();
  const sponsor = page.getByRole('group', { name: 'Who supports it?' });
  await sponsor.getByRole('textbox', { name: 'Name', exact: true }).fill('Chai Point & Sons');
  const link = sponsor.getByRole('textbox', { name: 'Their page, optional' });
  await link.fill('http://chai.example');
  await save.click();
  await expect(page.getByText('Use a whole address, such as https://example.com.')).toBeVisible();
  await expect(save).toBeDisabled();
  await link.fill('chai.example/tea');
  await save.click();
  await expect(page.locator('.toast')).toContainText(`Saved: who is on stage at ${show.name}`);
  await expect(page.getByText('Arjun Rao (Sitar), Meera')).toBeVisible();
  const { performers } = await setupOf(show, show.eventId);
  expect(performers.map(({ name, id }) => [name, id === before[0]!.id])).toEqual([
    ['Arjun Rao', false],
    ['Meera', true],
  ]);

  const buyer = await browser.newPage({ viewport: { width: 360, height: 780 } });
  // A page of an event is kept for a while
  await expect(async () => {
    await buyer.goto(show.path);
    await expect(buyer.getByRole('heading', { name: 'On stage' })).toBeVisible({ timeout: 500 });
  }).toPass();
  const bill = buyer.getByRole('region', { name: 'On stage' }).getByRole('listitem');
  await expect(bill).toHaveText(['Arjun RaoSitar', 'Meera']);
  const picture = bill.first().locator('.poster-picture');
  await picture.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    )
    .toBe(true);
  // Whoever has no picture has a drawn sheet of the same shape
  const shapes = await bill
    .locator('.poster')
    .evaluateAll((sheets) =>
      sheets.map(({ clientWidth, clientHeight }) => [clientWidth, clientHeight]),
    );
  expect(shapes).toEqual([
    [64, 80],
    [64, 80],
  ]);
  const supporter = buyer
    .getByRole('region', { name: 'Supported by' })
    .getByRole('link', { name: 'Chai Point & Sons (new tab)' });
  await expect(supporter).toHaveAttribute('href', 'https://chai.example/tea');
  await expect(supporter).toHaveAttribute('rel', 'sponsored noopener noreferrer');
  expect(await fits(buyer)).toBe(true);
  const told = (await buyer.locator('script[type="application/ld+json"]').allTextContents()).map(
    (text) => JSON.parse(text) as object,
  );
  expect(told).toContainEqual(
    expect.objectContaining({
      performer: [
        { '@type': 'PerformingGroup', name: 'Arjun Rao' },
        { '@type': 'PerformingGroup', name: 'Meera' },
      ],
      sponsor: [
        { '@type': 'Organization', name: 'Chai Point & Sons', url: 'https://chai.example/tea' },
      ],
    }),
  );
  await buyer.close();
});

test('two people change one bill, and the second is told instead of undoing what the first has saved', async ({
  page,
}) => {
  const show = await showOnSale();
  await putPeople(show, { performers: [{ name: 'Meera' }], sponsors: [] });
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const change = page.getByRole('button', { name: 'Change who is on stage and who supports it' });
  await change.click();
  await nameFields(page).fill('Tara');
  await putPeople(show, { performers: [{ name: 'Meera' }, { name: 'Arjun Rao' }], sponsors: [] });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(
    page.getByText(
      'Somebody has changed this event meanwhile. Press Cancel to see who is named now, then change it again.',
    ),
  ).toBeVisible();
  await expect(page.locator('.toast')).toContainText(`Not saved: who is on stage at ${show.name}`);
  // What was typed is still there to be copied
  await expect(nameFields(page)).toHaveValue('Tara');
  expect((await setupOf(show, show.eventId)).performers.map(({ name }) => name)).toEqual([
    'Meera',
    'Arjun Rao',
  ]);

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText('Meera, Arjun Rao')).toBeVisible();
  await change.click();
  await nameFields(page).first().fill('Tara');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Tara, Arjun Rao')).toBeVisible();
});

test('a new event waits for the pictures of its performers, and each lands next to its own name', async ({
  page,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, '/shows/new');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.getByRole('textbox', { name: 'Event name' }).fill('Two Voices');
  await choose(page, 'What is it?', 'Indian classical', 'raga');
  await chooseDay(page, 'Date', 15, { nextMonth: true });
  await choose(page, 'Start time', '7:30 pm');

  // One upload after the other waits, until the test lets it go
  const letGo: (() => void)[] = [];
  await page.route('**/uploads/**', async (route) => {
    await new Promise<void>((resolve) => letGo.push(resolve));
    await route.continue();
  });
  for (const [at, [name, width, height]] of (
    [
      ['Arjun Rao', 800, 1000],
      ['Meera', 1000, 800],
    ] as const
  ).entries()) {
    await page.getByRole('button', { name: 'Add a performer' }).click();
    await nameFields(page).last().fill(name);
    await page
      .getByLabel('Picture, optional')
      .last()
      .setInputFiles(await pictureOf(page, width, height));
    await expect.poll(() => letGo.length).toBe(at + 1);
  }
  await goOn.click();
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();

  const save = page.getByRole('button', { name: 'Save as draft' });
  const onTheWay = page.getByText(/^A picture for the names on stage is still on its way\./);
  await expect(onTheWay).toBeVisible();
  await expect(save).toBeDisabled();
  // The second arrives first, and one is still missing
  const arrived = page.waitForResponse(
    async (answer) =>
      /\/v1\/pictures\/[^/]+$/.test(answer.url()) &&
      ((await answer.json()) as Json<PictureFile>).status === 'ready',
  );
  letGo[1]!();
  await arrived;
  await expect(onTheWay).toBeVisible();
  await expect(save).toBeDisabled();
  letGo[0]!();
  await expect(onTheWay).toBeHidden();
  await save.click();
  await expect(page.getByText('Saved as a draft', { exact: true })).toBeVisible();
  const { performers } = await setupOf(show, new URL(page.url()).pathname.split('/').at(-1)!);
  expect(performers.map(({ name, picture }) => [name, picture?.width, picture?.height])).toEqual([
    ['Arjun Rao', 800, 1000],
    ['Meera', 1000, 800],
  ]);
});

test('a long bill opens on a press, and a name on it leads to the event on Explore', async ({
  page,
}) => {
  // A name of its own, so that only this event has it
  const name = `Zubin ${randomUUID().slice(0, 6)}`;
  const show = await showOnSale({ city: 'Shillong' });
  const many: Partial<EventPeople['performers'][number]>[] = [
    { name },
    ...Array.from({ length: 9 }, (_, i) => ({ name: `Dancer ${i + 1}` })),
  ];
  await putPeople(show, { performers: many, sponsors: [] });

  await page.goto('/explore');
  await fillWhenReady(page.getByRole('searchbox', { name: 'Search' }), name.toLowerCase());
  await page
    .getByRole('listbox', { name: 'Suggestions' })
    .getByRole('option', { name: new RegExp(`^${name}.*1 event`) })
    .click();
  await expect(page).toHaveURL(`/explore?${new URLSearchParams({ q: name })}`);
  await page
    .getByRole('link', { name: new RegExp(show.name) })
    .first()
    .click();

  const bill = page.getByRole('region', { name: 'On stage' });
  await expect(bill.getByText('Dancer 5', { exact: true })).toBeVisible();
  await expect(bill.getByText('Dancer 6', { exact: true })).toBeHidden();
  await bill.getByText('Show all 10 names').click();
  await expect(bill.getByText('Dancer 9', { exact: true })).toBeVisible();
});
