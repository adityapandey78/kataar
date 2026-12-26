import { isFreeAt, type LiveMessages, setFreeAt } from '@kataar/shared';
import { findEvent } from '../recording.ts';
import type { DemoEvent } from '../types/explore.ts';
import type { Answer, Question } from '../types/question.ts';
import { standingOrders } from './orders.ts';

/** Shorter than a host lets an answer take. The browser comes back by itself. */
const STAYS_MS = 50_000;
const NEXT_BUYER_MS = 4_000;
const COMES_BACK_MS = 1_000;

const encoder = new TextEncoder();
const message = (name: keyof LiveMessages, data: object) =>
  encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);

const freeNow = ({ visit, now }: Question, event: DemoEvent) => {
  const seats = new Uint8Array(Buffer.from(event.free.seats, 'base64'));
  const places = { ...event.free.places };
  for (const { order } of standingOrders(visit, event, now)) {
    order.seats.forEach((index) => setFreeAt(seats, index, false));
    for (const [place, quantity] of order.standing) {
      const id = event.details.sections[place]!.id;
      places[id] = Math.max(0, (places[id] ?? 0) - quantity);
    }
  }
  return { seats, places };
};

/** Two seats side by side, as people buy them. None in a hall that is nearly full: then nothing would be left for the visitor. */
const pickForSomebody = (seats: Uint8Array): number[] => {
  const start = Math.floor(Math.random() * seats.length * 8);
  return isFreeAt(seats, start) && isFreeAt(seats, start + 1) ? [start, start + 1] : [];
};

/** Other people buy while somebody looks, or a page about a flash sale would stand still. */
export const watchSeats: Answer = (question) => {
  const event = findEvent(question.params.id, question.now);
  const { seats, places } = freeNow(question, event);
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(line) {
      line.enqueue(encoder.encode(`retry: ${COMES_BACK_MS}\n\n`));
      line.enqueue(
        message('snapshot', {
          seats: Buffer.from(seats).toString('base64'),
          places,
          fullBatches: event.free.fullBatches,
        }),
      );
      const leavesAt = Date.now() + STAYS_MS;
      timer = setInterval(() => {
        const taken = pickForSomebody(seats);
        taken.forEach((index) => setFreeAt(seats, index, false));
        // Also when nobody bought: it tells the line that somebody is still there
        line.enqueue(message('delta', { taken, freed: [], places: {} }));
        if (Date.now() >= leavesAt) {
          clearInterval(timer);
          line.close();
        }
      }, NEXT_BUYER_MS);
    },
    cancel() {
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform' },
  });
};
