import { setTimeout as sleep } from 'node:timers/promises';
import type { Person } from './client.ts';
import { eventNamed, MEERA, type Pay, Room, STORE } from './seed.ts';

const EVERY_MS = 20_000;
/** Once they only look. Whoever lets ten holds go within the time of twenty has to wait, and there are four of them. */
const LOOKING_EVERY_MS = 300_000;
/** The hall never sells out, or there would be nothing left to watch. */
const STOP_BUYING_AT = 0.8;

/** Buyers at Midnight Qawwali, for as long as the demo runs: seats are held, most are bought, some are let go. */
export const crowd = async (buyers: Person[], pay: Pay): Promise<never> => {
  for (const buyer of buyers) {
    await buyer.signIn();
  }
  const eventId = await eventNamed('Midnight Qawwali');
  const room = new Room(STORE.slug, eventId, pay);
  for (let turn = 0; ; turn++) {
    // A busy or restarting API only costs a turn
    const bought = await visit(room, eventId, buyers[turn % buyers.length]!, turn, pay).catch(
      (error: unknown) => {
        process.stderr.write(`Demo crowd: ${String(error)}\n`);
        return false;
      },
    );
    await sleep(bought ? EVERY_MS : LOOKING_EVERY_MS);
  }
};

/** Whether they bought. */
const visit = async (
  room: Room,
  eventId: string,
  buyer: Person,
  turn: number,
  pay: Pay,
): Promise<boolean> => {
  const { show } = await MEERA.call<{ show: { sold: number; capacity: number } }>(
    `/v1/events/${eventId}/sales`,
  );
  const { id } = await room.hold(buyer, 1 + (turn % 4));
  await sleep(6_000 + (turn % 5) * 1_500);
  const buys = turn % 5 !== 4 && show.sold / show.capacity <= STOP_BUYING_AT;
  if (buys) {
    await pay((await room.openPayment(buyer, id)).clientParams.orderId);
  } else {
    await buyer.call(`/v1/store/${STORE.slug}/holds/${id}`, undefined, 'DELETE');
  }
  return buys;
};
