import { setTimeout as sleep } from 'node:timers/promises';
import type { Person } from './client.ts';
import { eventNamed, MEERA, type Pay, Room, STORE } from './seed.ts';

const EVERY_MS = 20_000;
/** The hall never sells out, or there would be nothing left to watch. */
const STOP_BUYING_AT = 0.8;

/** Buyers at Midnight Qawwali, for as long as the demo runs: seats are held, most are bought, some are let go. */
export async function crowd(buyers: Person[], pay: Pay): Promise<never> {
  for (const buyer of buyers) await buyer.signIn();
  const eventId = await eventNamed('Midnight Qawwali');
  const room = new Room(STORE.slug, eventId, pay);
  for (let turn = 0; ; turn++) {
    // A busy or restarting API only costs a turn
    await visit(room, eventId, buyers[turn % buyers.length]!, turn, pay).catch((error: unknown) => process.stderr.write(`Demo crowd: ${String(error)}\n`));
    await sleep(EVERY_MS);
  }
}

async function visit(room: Room, eventId: string, buyer: Person, turn: number, pay: Pay): Promise<void> {
  const { show } = await MEERA.call<{ show: { sold: number; capacity: number } }>(`/v1/events/${eventId}/sales`);
  const { id } = await room.hold(buyer, 1 + (turn % 4));
  await sleep(6_000 + (turn % 5) * 1_500);
  if (turn % 5 === 4 || show.sold / show.capacity > STOP_BUYING_AT) await buyer.call(`/v1/store/${STORE.slug}/holds/${id}`, undefined, 'DELETE');
  else await pay((await room.openPayment(buyer, id)).clientParams.orderId);
}
