import { type Browser, expect, type Page, test } from '@playwright/test';
import type { EventSetup, Greeting, Json, NewGreeting, NewVideo } from '@kataar/shared';
import {
  canAnswer,
  choose,
  chooseDay,
  holdBack,
  kataarDecides,
  lookAway,
  openDashboard,
  type Show,
  showOnSale,
  standsStill,
} from '@e2e/support';

// One video for an event, and greetings that performers send without an account

/** A film with a tone, as a phone or a browser records it. It never says how long it is. */
const filmOf = async (page: Page, seconds: number, [width, height] = [320, 180]) => {
  const data = await page.evaluate(
    async ([length, wide, high]) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high });
      const paint = canvas.getContext('2d')!;
      let turn = 0;
      const drawing = setInterval(() => {
        paint.fillStyle = `hsl(${(turn += 9)} 80% 45%)`;
        paint.fillRect(0, 0, wide, high);
      }, 40);
      const sound = new AudioContext();
      const [tone, out] = [sound.createOscillator(), sound.createMediaStreamDestination()];
      tone.connect(out);
      tone.start();
      const recorder = new MediaRecorder(
        new MediaStream([...canvas.captureStream(25).getTracks(), ...out.stream.getTracks()]),
        { mimeType: 'video/webm' },
      );
      const parts: Blob[] = [];
      recorder.ondataavailable = (part) => parts.push(part.data);
      const done = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.start();
      setTimeout(() => recorder.stop(), length * 1_000);
      await done;
      clearInterval(drawing);
      await sound.close();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',').at(-1)!);
        reader.readAsDataURL(new Blob(parts));
      });
    },
    [seconds, width, height] as [number, number, number],
  );
  return { name: 'film.webm', mimeType: 'video/webm', buffer: Buffer.from(data, 'base64') };
};

/** What the videos of a page are doing. */
const film = (page: Page, which = 0) => page.locator('video').nth(which);
const isRunning = (page: Page, which = 0) =>
  film(page, which).evaluate((video: HTMLVideoElement) => !video.paused && video.currentTime > 0);
const pressUndo = async (page: Page) => {
  const slip = page.locator('.toast').filter({ has: page.getByRole('button', { name: 'Undo' }) });
  await standsStill(slip);
  await slip.getByRole('button', { name: 'Undo' }).click();
};
const visitor = async (browser: Browser) => (await browser.newContext()).newPage();
/** The page behind the link of a performer, as it asks how things are. */
const ITSELF = /\/v1\/greeting-links\/[^/]+$/;

/** Who is on stage. Only they can be asked for a greeting. */
const putOnStage = async ({ organizer, eventId }: Show, ...names: string[]): Promise<void> => {
  expect(
    (
      await organizer.put(`/v1/events/${eventId}/people`, {
        data: { performers: names.map((name) => ({ name })), sponsors: [] },
      })
    ).ok(),
  ).toBe(true);
};

const askFor = async ({ organizer, eventId }: Show, performer: string) => {
  const { performers } = (await (
    await organizer.get(`/v1/events/${eventId}`)
  ).json()) as Json<EventSetup>;
  const { id: performerId } = performers.find(({ name }) => name === performer)!;
  return (await (
    await organizer.post(`/v1/events/${eventId}/greetings`, { data: { performerId } })
  ).json()) as Json<NewGreeting>;
};

/** A greeting that has arrived, sent without any page. */
const greetingFrom = async (
  show: Show,
  performer: string,
  { mimeType, buffer }: Awaited<ReturnType<typeof filmOf>>,
): Promise<string> => {
  const { id, link } = await askFor(show, performer);
  const path = `/v1/greeting-links/${link.split('/').at(-1)}/videos`;
  const { id: fileId, upload } = (await (
    await show.organizer.post(path, { data: { type: mimeType, bytes: buffer.length } })
  ).json()) as Json<NewVideo>;
  expect(
    (
      await fetch(upload.url, {
        method: 'PUT',
        headers: upload.headers,
        body: new Uint8Array(buffer),
      })
    ).status,
  ).toBe(200);
  expect((await show.organizer.post(`${path}/${fileId}/sent`)).ok()).toBe(true);
  await expect
    .poll(
      async () =>
        (
          (await (await show.organizer.get(`/v1/events/${show.eventId}/greetings`)).json()) as {
            greetings: Json<Greeting>[];
          }
        ).greetings.find((one) => one.id === id)?.state,
      { timeout: 30_000 },
    )
    .toBe('arrived');
  return id;
};

const NOT_A_VIDEO = 'This file is not a video we can use. Send an MP4, MOV or WebM.';

test('an organizer adds a video, and it plays for buyers once they press play', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await expect(page.getByRole('heading', { name: 'No video yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Change the video' }).click();
  const field = page.getByLabel('Video, optional');
  await expect(field).toBeFocused();
  await field.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Bring chairs'),
  });
  await expect(page.getByText(NOT_A_VIDEO)).toBeVisible();
  // One that only says it is a video is found out when it is opened
  await field.setInputFiles({
    name: 'film.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('Bring chairs'),
  });
  await expect(page.getByText('Being prepared')).toBeVisible();
  await expect(page.getByText(NOT_A_VIDEO)).toBeVisible();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();

  const made = await filmOf(page, 5);
  // The connection is gone on the way
  await page.route('**/uploads/**', (route) => route.abort(), { times: 1 });
  await field.setInputFiles(made);
  await expect(page.getByText(/connection/)).toBeVisible();
  await field.setInputFiles(made);
  await page
    .getByRole('textbox', { name: /^What is said in it/ })
    .fill('See you there.\nBring chairs.');
  await save.click();
  await expect(page.getByText(`Video saved: ${show.name}`)).toBeVisible();

  const buyer = await visitor(browser);
  const loaded: string[] = [];
  buyer.on('request', (request) => {
    if (request.url().endsWith('.mp4')) {
      loaded.push(request.url());
    }
  });
  const start = buyer.getByRole('button', { name: /^Play, 0:0\d: the video of / });
  // A page of an event is kept for a while
  await expect(async () => {
    await buyer.goto(show.path);
    await expect(start).toBeVisible({ timeout: 500 });
  }).toPass();
  await canAnswer(start);
  expect(await buyer.locator('script[type="application/ld+json"]').textContent()).toContain(
    '"VideoObject"',
  );
  await start.scrollIntoViewIfNeeded();
  expect(loaded).toEqual([]);

  // It does not come, and then it does
  await buyer.route('**/video.mp4', (route) => route.abort());
  await start.click();
  const failed = buyer.getByRole('alert').filter({ hasText: 'This video did not load.' });
  await expect(failed).toBeVisible();
  await buyer.unroute('**/video.mp4');
  await failed.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => isRunning(buyer)).toBe(true);
  // The keyboard is where it stops, and its sound is on because somebody asked for it
  const pause = buyer.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause).toBeFocused();
  expect(await film(buyer).evaluate((video: HTMLVideoElement) => video.muted)).toBe(false);
  await buyer.keyboard.press('Space');
  await expect.poll(() => isRunning(buyer)).toBe(false);

  const seek = buyer.getByRole('slider', { name: 'Position in the video' });
  await seek.focus();
  await buyer.keyboard.press('Home');
  await buyer.keyboard.press('ArrowRight');
  await buyer.keyboard.press('ArrowRight');
  await expect(seek).toHaveAttribute('aria-valuetext', '2 seconds');
  expect(await film(buyer).evaluate((video: HTMLVideoElement) => video.currentTime)).toBe(2);
  await buyer.getByRole('button', { name: 'Sound off' }).click();
  await expect(buyer.getByRole('button', { name: 'Sound on' })).toBeVisible();
  expect(await film(buyer).evaluate((video: HTMLVideoElement) => video.muted)).toBe(true);
  await buyer.getByRole('button', { name: 'Full screen', exact: true }).click();
  await buyer.getByRole('button', { name: 'Leave full screen' }).click();
  await expect(buyer.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible();
  await buyer.getByText('What is said', { exact: true }).click();
  await expect(buyer.getByText('Bring chairs.')).toBeVisible();

  // It stops when it leaves the screen
  await buyer.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => isRunning(buyer)).toBe(true);
  await buyer.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect
    .poll(() => film(buyer).evaluate((video: HTMLVideoElement) => video.paused && !video.ended))
    .toBe(true);

  // Taken away, and put back from the slip of paper
  await page.getByRole('button', { name: 'Change the video' }).click();
  await page.getByRole('button', { name: 'Take the video away' }).click();
  await save.click();
  await expect(page.getByRole('heading', { name: 'No video yet' })).toBeVisible();
  await pressUndo(page);
  await expect(
    page.getByRole('region', { name: 'Message' }).getByText(`The video is back: ${show.name}`),
  ).toBeVisible();
  // Kataar can take it down, and then nobody puts it back
  await kataarDecides('take-video', show.eventId);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No video yet' })).toBeVisible();
  await expect(async () => {
    await buyer.reload();
    await expect(buyer.getByRole('heading', { name: show.name })).toBeVisible();
    await expect(start).toHaveCount(0, { timeout: 500 });
  }).toPass();
});

test('a performer sends a greeting without an account, and buyers see it once the organizer said yes', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  // Nobody is on stage yet, so there is nobody to ask
  await expect(page.getByText(/^Name who is on stage first\./)).toBeVisible();
  await page.getByRole('button', { name: 'Change who is on stage and who supports it' }).click();
  for (const [place, name] of ['Asha Rao', 'Ravi'].entries()) {
    await page.getByRole('button', { name: 'Add a performer' }).click();
    await page
      .getByRole('group', { name: `performer ${place + 1}`, exact: true })
      .getByRole('textbox', { name: 'Name' })
      .fill(name);
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const make = page.getByRole('button', { name: 'Make a link' });
  await expect(make).toBeDisabled();
  await choose(page, 'Who should send a greeting?', 'Asha Rao');
  await make.click();
  const once = page.getByRole('group', { name: 'Link for Asha Rao' });
  await expect(once).toBeFocused();
  const link = (await once.locator('code').textContent())!;
  await once.getByRole('button', { name: 'I have saved it' }).click();
  await expect(page.getByText(/^Has a link, good until/)).toBeVisible();
  await expect(page.getByText(link)).toHaveCount(0);

  const performer = await visitor(browser);
  await performer.goto(link);
  await expect(
    performer.getByRole('heading', { name: `A greeting for ${show.name}` }),
  ).toBeVisible();
  await expect(
    performer.getByText('Asha Rao, Indie Nights asks you for a short video.'),
  ).toBeVisible();
  const field = performer.getByLabel('Your video');
  const letAnswer = await holdBack(performer, ITSELF);
  await field.setInputFiles({
    name: 'film.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('Hello'),
  });
  await expect(performer.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  // It is no video, so the link is still good, and the page says so by itself
  letAnswer();
  await expect(performer.getByText(NOT_A_VIDEO)).toBeVisible();
  await field.setInputFiles(await filmOf(performer, 6));
  await expect(performer.getByText('Your video is there, Asha Rao.')).toBeVisible();
  // Whom to ask who wants it back
  await expect(performer.getByText('Ask Indie Nights to delete it.')).toBeVisible();
  await expect(performer.getByRole('link', { name: 'help@kataar.test' })).toHaveAttribute(
    'href',
    'mailto:help@kataar.test',
  );
  await performer.reload();
  await expect(performer.getByText('Your video is there, Asha Rao.')).toBeVisible();
  await expect(field).toHaveCount(0);

  const buyer = await visitor(browser);
  await buyer.goto(show.path);
  await expect(buyer.getByRole('heading', { name: show.name })).toBeVisible();
  await expect(buyer.getByRole('heading', { name: 'A greeting' })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Asha Rao sent a greeting' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('Only you see it so far.')).toBeVisible();
  await page.getByRole('button', { name: /^Show it: / }).click();
  await expect(page.getByText('Buyers see it: Asha Rao')).toBeVisible();
  const start = buyer.getByRole('button', { name: /^Play, 0:0\d: the greeting from Asha Rao$/ });
  await expect(async () => {
    await buyer.reload();
    await expect(start).toBeVisible({ timeout: 500 });
  }).toPass();
  await canAnswer(start);
  await start.click();
  await expect.poll(() => isRunning(buyer)).toBe(true);

  // Whoever leaves the bill takes the greeting along
  await page.getByRole('button', { name: 'Change who is on stage and who supports it' }).click();
  await page.getByRole('button', { name: 'Remove Asha Rao' }).click();
  await expect(
    page.getByText(/A performer who is removed takes their greeting along\.$/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No greetings yet' })).toBeVisible();
  await performer.reload();
  await expect(performer.getByRole('heading', { name: 'This link is over' })).toBeVisible();
});

test('a video in the form of a new event goes with one press, and comes back with another', async ({
  page,
}) => {
  await openDashboard(page, await showOnSale(), '/shows/new');
  await page.getByLabel('Video, optional').setInputFiles(await filmOf(page, 2));
  const words = page.getByRole('textbox', { name: /^What is said in it/ });
  await words.fill('See you there.');
  await page.getByRole('button', { name: 'Take the video away' }).click();
  await expect(words).toHaveCount(0);
  await pressUndo(page);
  await expect(words).toHaveValue('See you there.');

  // Another one is sent while the rest is filled in, and nothing is saved without it
  const field = page.getByLabel('Video, optional');
  const letGo = await holdBack(page, '**/uploads/**');
  await field.setInputFiles(await filmOf(page, 3));
  await page.getByRole('textbox', { name: 'Event name' }).fill('Filmed Night');
  await choose(page, 'What is it?', 'Garba and dandiya', 'dandiya');
  await chooseDay(page, 'Date', 15, { nextMonth: true });
  await choose(page, 'Start time', '7:00 pm');
  const goOn = page.getByRole('button', { name: 'Continue' });
  await goOn.click();
  await page.getByRole('radio', { name: /Rang Bhavan/ }).check();
  await goOn.click();
  await page.getByRole('switch', { name: 'This event is free' }).check();
  await goOn.click();
  await expect(page.getByText(/^Your video is still on its way\./)).toBeVisible();
  const save = page.getByRole('button', { name: 'Save as draft' });
  await expect(save).toBeDisabled();
  letGo();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.toast')).toContainText('Saved as a draft: Filmed Night');
});

test('a form is not saved while the length of a video is still read', async ({ page }) => {
  const show = await showOnSale();
  await openDashboard(page, show, `/shows/${show.eventId}`);
  await page.getByRole('button', { name: 'Change the video' }).click();
  const field = page.getByLabel('Video, optional');
  await field.setInputFiles(await filmOf(page, 2));
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeEnabled();
  // This browser takes a while to say how long a video is. Nothing of it is sent before that
  await page.evaluate(() => void (HTMLMediaElement.prototype.addEventListener = () => {}));
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await field.setInputFiles({
    name: 'film.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('Bring chairs'),
  });
  await expect(page.getByText('Sending your video')).toBeVisible();
  await expect(save).toBeDisabled();
  expect(asked.filter((url) => url.endsWith('/v1/videos'))).toEqual([]);
});

test('what goes wrong on the way of a greeting is said, and nobody sends a video twice for it', async ({
  page: performer,
}) => {
  const show = await showOnSale();
  await putOnStage(show, 'Asha Rao');
  const { link } = await askFor(show, 'Asha Rao');
  await performer.route(ITSELF, (route) => route.abort());
  await performer.goto(link);
  await expect(performer.getByText(/^Your link did not load\./)).toBeVisible();
  await performer.unroute(ITSELF);
  await performer.getByRole('button', { name: 'Try again' }).click();
  await expect(
    performer.getByRole('heading', { name: `A greeting for ${show.name}` }),
  ).toBeVisible();

  // The address is the key, so nobody else is told it
  await expect(performer.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(performer.locator('meta[name=referrer]')).toHaveAttribute('content', 'no-referrer');
  await expect(performer.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/sign-in?next=%2Fexplore',
  );
  // A robot that may not read the page would not read there that it is not wanted
  expect(await (await performer.request.get('/robots.txt')).text()).not.toContain('greeting');

  const field = performer.getByLabel('Your video');
  const made = await filmOf(performer, 3);
  let sentToStorage = 0;
  performer.on('request', (request) => {
    if (request.method() === 'PUT') {
      sentToStorage += 1;
    }
  });
  await performer.route('**/v1/greeting-links/*/videos', (route) => route.abort(), { times: 1 });
  await field.setInputFiles(made);
  await expect(performer.getByText(/^No answer came/)).toBeVisible();
  await performer.route('**/uploads/**', (route) => route.abort(), { times: 1 });
  await field.setInputFiles(made);
  await expect(performer.getByText(/^We could not reach Kataar\./)).toBeVisible();

  // The word that it is there gets lost, and is said again. Then the page hears nothing for a while
  sentToStorage = 0;
  await performer.route('**/sent', (route) => route.abort(), { times: 1 });
  await performer.route(ITSELF, (route) => route.abort());
  const unheard = performer.waitForEvent('requestfailed', (request) => ITSELF.test(request.url()));
  await field.setInputFiles(made);
  await unheard;
  await expect(performer.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(field).toHaveCount(0);
  await performer.unroute(ITSELF);
  await expect(performer.getByText('Your video is there, Asha Rao.')).toBeVisible();
  expect(sentToStorage).toBe(1);
});

test('the greetings of an event say what did not work', async ({ page }) => {
  const show = await showOnSale();
  await putOnStage(show, 'Asha Rao');
  await page.goto(show.path);
  await greetingFrom(show, 'Asha Rao', await filmOf(page, 2));
  const list = `**/v1/events/${show.eventId}/greetings`;
  await page.route(list, (route) => route.abort());
  await openDashboard(page, show, `/shows/${show.eventId}`);
  const failed = page.getByText(/^The greetings did not load\./);
  await expect(failed).toBeVisible();
  await page.unroute(list);
  // It also asks by itself, every few seconds
  await expect(page.getByRole('heading', { name: 'Asha Rao sent a greeting' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(failed).toHaveCount(0);

  const unsure = page.getByText(
    'We could not tell whether it worked. Press the button again: that is safe.',
  );
  await page.route(list, (route) =>
    route.request().method() === 'POST' ? route.abort() : route.fallback(),
  );
  // With one performer there is nothing to choose
  await page.getByRole('button', { name: 'Make a link' }).click();
  await expect(page.getByText(/^We could not tell whether the link was made\./)).toBeVisible();
  await page.route('**/v1/greetings/*', (route) => route.abort());
  await page.getByRole('button', { name: /^Show it: / }).click();
  await expect(unsure).toBeVisible();
  await page.getByRole('button', { name: /^Do not use it: / }).click();
  const question = page.getByRole('alertdialog', { name: 'Delete the greeting from Asha Rao?' });
  await question.getByRole('button', { name: 'Delete it' }).click();
  await expect(
    question.getByText(
      'We could not tell whether it worked. Press the button again: that is safe.',
    ),
  ).toBeVisible();
  await page.unroute('**/v1/greetings/*');
  await question.getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByRole('heading', { name: 'No greetings yet' })).toBeVisible();
});

test('one video plays at a time, only while somebody looks, and an upright one can be used on a small phone', async ({
  page,
  browser,
}) => {
  const show = await showOnSale();
  await putOnStage(show, 'Asha Rao', 'Ravi');
  await page.goto(show.path);
  for (const [performer, size] of [
    ['Asha Rao', [180, 320]],
    ['Ravi', [320, 180]],
  ] as const) {
    const id = await greetingFrom(show, performer, await filmOf(page, 8, [...size]));
    expect(
      (
        await show.organizer.put(`/v1/greetings/${id}`, {
          data: { shown: true, onAllDates: false, words: null },
        })
      ).ok(),
    ).toBe(true);
  }
  const buyer = await (
    await browser.newContext({ viewport: { width: 360, height: 640 } })
  ).newPage();
  const startOf = (performer: string) =>
    buyer.getByRole('button', {
      name: new RegExp(`^Play, 0:0\\d: the greeting from ${performer}$`),
    });
  // A page of an event is kept for a while
  await expect(async () => {
    await buyer.goto(show.path);
    await expect(startOf('Ravi')).toBeVisible({ timeout: 500 });
  }).toPass();
  await canAnswer(startOf('Asha Rao'));
  await startOf('Asha Rao').click();
  await expect.poll(() => isRunning(buyer)).toBe(true);
  const upright = buyer.getByRole('group', { name: 'the greeting from Asha Rao' });
  const frame = (await upright.boundingBox())!;
  expect((await upright.locator('.seek-track').boundingBox())!.width).toBeGreaterThan(150);
  for (const button of await upright.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(await buyer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  // Both on the screen, so that only the second one can have stopped the first
  await buyer.setViewportSize({ width: 360, height: 1_600 });
  await upright.scrollIntoViewIfNeeded();
  await startOf('Ravi').click();
  await expect.poll(() => isRunning(buyer, 1)).toBe(true);
  expect(await film(buyer).evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  await lookAway(buyer, true);
  expect(await film(buyer, 1).evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
});
