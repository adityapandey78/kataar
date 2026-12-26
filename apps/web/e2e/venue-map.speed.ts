import { expect, type Page, test } from '@playwright/test';
import { type Show, createShowOnSale } from '@e2e/support';
import { buildStadium } from '@e2e/venues';

// Drags and zooms a 50,544-seat stadium with real mouse input while seats keep changing hands, and times every frame.
// The processor is slowed 4 times to stand in for a mid-range laptop; the graphics card cannot be slowed.

const SECONDS = 6;
const SLOWDOWN = 4;

interface Frames {
  fps: number;
  p95: number;
  p99: number;
  longest: number;
  late: number;
  /** Share of frames in which the map was really drawn again, and the most seats one of them drew. */
  drawn: string;
  seats: number;
}

/** Counts what reaches the graphics card, so that a map standing still cannot pass for a fast one. */
const countDrawing = (page: Page) =>
  page.addInitScript(() => {
    const drawing = { quads: 0 };
    Object.assign(window, { drawing });
    const original = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function drawElements(
      mode,
      count,
      type,
      offset,
    ) {
      drawing.quads += count / 6;
      return original.call(this, mode, count, type, offset);
    };
  });

const startTiming = (page: Page) =>
  page.evaluate(() => {
    const { drawing } = window as unknown as { drawing: { quads: number } };
    drawing.quads = 0;
    const times: number[] = [];
    const quads: number[] = [];
    const tick = (now: number) => {
      times.push(now);
      quads.push(drawing.quads);
      drawing.quads = 0;
      frames.request = requestAnimationFrame(tick);
    };
    const frames = { times, quads, request: requestAnimationFrame(tick) };
    Object.assign(window, { frames });
  });

const stopTiming = (page: Page): Promise<Frames> =>
  page.evaluate(() => {
    const { times, quads, request } = (
      window as unknown as { frames: { times: number[]; quads: number[]; request: number } }
    ).frames;
    cancelAnimationFrame(request);
    const gaps = times
      .slice(1)
      .map((time, i) => time - times[i]!)
      .toSorted((a, b) => a - b);
    const at = (share: number) => Math.round(gaps[Math.floor(gaps.length * share)]! * 10) / 10;
    const total = gaps.reduce((sum, gap) => sum + gap, 0);
    return {
      fps: Math.round((gaps.length / total) * 10_000) / 10,
      p95: at(0.95),
      p99: at(0.99),
      longest: at(0.9999),
      late: gaps.filter((gap) => gap > 25).length,
      drawn: `${Math.round((quads.filter((count) => count > 0).length / quads.length) * 100)}%`,
      seats: Math.round(Math.max(...quads)),
    };
  });

const measureFrames = async (page: Page, action: () => Promise<void>): Promise<Frames> => {
  await startTiming(page);
  const until = Date.now() + SECONDS * 1_000;
  while (Date.now() < until) {
    await action();
  }
  return stopTiming(page);
};

const loadSeatIds = async ({ organizer, eventId, slug }: Show): Promise<string[][]> => {
  const eventPath = `/v1/store/${slug}/events/${eventId}`;
  const event = await organizer.get(eventPath);
  const { sections } = (await event.json()) as { sections: { id: string }[] };
  return Promise.all(
    sections.slice(0, 4).map(async ({ id }) => {
      const seats = await organizer.get(`${eventPath}/sections/${id}/seats`);
      const { seatIds } = (await seats.json()) as { seatIds: string[] };
      return seatIds;
    }),
  );
};

const keepSelling = async (show: Show, isOver: () => boolean) => {
  const { organizer, eventId } = show;
  const blocks = await loadSeatIds(show);
  let rounds = 0;
  while (!isOver()) {
    const holds = await Promise.all(
      blocks.flatMap((seatIds) =>
        Array.from({ length: 5 }, (_, i) =>
          organizer.post(`/v1/events/${eventId}/holds`, {
            data: { seatIds: seatIds.slice(i * 10, i * 10 + 10), generalAdmission: [] },
          }),
        ),
      ),
    );
    if (!holds.every((hold) => hold.ok())) {
      throw new Error(`A hold failed: ${await holds.find((hold) => !hold.ok())?.text()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
    await Promise.all(
      holds.map(async (hold) =>
        organizer.delete(`/v1/holds/${((await hold.json()) as { id: string }).id}`),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 500));
    rounds++;
  }
  return rounds;
};

const readGraphicsCard = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    return names ? String(gl?.getParameter(names.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });

test('50,544 seats move at 60 frames a second', async ({ page }) => {
  await countDrawing(page);
  const show = await createShowOnSale({ venue: buildStadium() });
  await page.goto(show.path);
  const map = page.getByRole('img', { name: /Map of the venue/ });
  await map.locator('canvas').waitFor();
  await map.scrollIntoViewIfNeeded();
  await expect(page.getByText('Updates live')).toBeVisible();
  await page.waitForTimeout(1_000);

  const card = await readGraphicsCard(page);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });

  const box = (await map.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const zoom = async (delta: number, times: number) => {
    await page.keyboard.down('Control');
    // Several at a time: a trackpad sends them faster than one can be waited for
    for (let i = 0; i < times; i += 4) {
      await Promise.all(Array.from({ length: 4 }, () => page.mouse.wheel(0, delta)));
    }
    await page.keyboard.up('Control');
  };
  const zoomInAndOut = async () => {
    await zoom(-2, 80);
    await zoom(2, 80);
  };
  const drag = async () => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 260, y + 160, { steps: 40 });
    await page.mouse.move(x - 260, y - 160, { steps: 80 });
    await page.mouse.move(x, y, { steps: 40 });
    await page.mouse.up();
  };

  let isOver = false;
  const selling = keepSelling(show, () => isOver);
  await page.mouse.move(x, y + box.height * 0.35);
  const results: Record<string, Frames> = {
    'zooming in and out': await measureFrames(page, zoomInAndOut),
  };
  await zoom(-6, 10);
  results['dragging, whole stand in view'] = await measureFrames(page, drag);
  isOver = true;
  const rounds = await selling;

  process.stdout.write(
    `${JSON.stringify({ card, processorSlowedTimes: SLOWDOWN, seatChanges: rounds * 400, results }, null, 2)}\n`,
  );
  expect(rounds).toBeGreaterThan(5);
  for (const { fps, p95, seats } of Object.values(results)) {
    expect(seats).toBeGreaterThan(10_000);
    expect(fps).toBeGreaterThan(58);
    expect(p95).toBeLessThan(20);
  }
});
