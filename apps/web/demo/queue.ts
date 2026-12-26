import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  type Json,
  type HmacKey,
  importTokenKey,
  positionOf,
  type RoomPlace,
  type RoomView,
  signToken,
} from '@kataar/shared';
import { ASHA, QUEUE_OPENS_MS, STORE } from './seed.ts';

const PEOPLE = 600;
/** One in so many comes in when called. The others gave up, so the line goes on moving without anyone buying. */
const ONE_IN = 8;

/** People in the waiting room of an event: they join until sales open, and are called with the visitor among them. */
export const queue = async (eventId: string): Promise<void> => {
  const key = await importTokenKey(process.env.GATE_SECRET!);
  // The first one to ask for a pass opens the room
  await ASHA.call(`/v1/store/${STORE.slug}/events/${eventId}/room-pass`, {});
  const places: RoomPlace[] = [];
  for (let i = 0; i < PEOPLE; i++) {
    const place = await join(key, eventId).catch(() => null); // the gate hears of the room within a second
    if (place) {
      places.push(place);
    }
    await sleep((QUEUE_OPENS_MS * 0.9) / PEOPLE);
  }
  await comeIn(
    eventId,
    places.filter((_, i) => i % ONE_IN === 0),
  );
};

const join = async (key: HmacKey, eventId: string): Promise<RoomPlace> => {
  const pass = await signToken(key, {
    purpose: 'pass',
    eventId,
    buyerId: randomUUID(),
    number: null,
    until: Date.now() + 60_000,
  });
  return gate<RoomPlace>(`/rooms/${eventId}/places`, { pass });
};

/** Each of them enters when called. */
const comeIn = async (eventId: string, places: RoomPlace[]): Promise<void> => {
  let waiting: { place: string; position: number }[] | null = null;
  while (waiting?.length !== 0) {
    await sleep(2_000);
    const { draw, called } = await gate<Json<RoomView>>(`/rooms/${eventId}`);
    if (!draw) {
      continue;
    }
    waiting ??= await Promise.all(
      places.map(async ({ place, number }) => ({
        place,
        position: await positionOf(number, draw),
      })),
    );
    for (const { place } of waiting.filter(({ position }) => position <= called)) {
      await gate(`/rooms/${eventId}/admissions`, { place }).catch(() => null);
    }
    waiting = waiting.filter(({ position }) => position > called);
  }
};

const gate = async <T>(path: string, body?: object): Promise<T> => {
  const answer = await fetch(
    process.env.GATE_URL + path,
    body && {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!answer.ok) {
    throw new Error(`The gate answered ${answer.status} to ${path}`);
  }
  return (await answer.json()) as T;
};
