import type { CheckoutView, Discovery, HoldView, Json, SeatMap } from '@kataar/shared';
import { answer, SIDE, type Side, SIDE_COOKIE } from '../index.ts';
import { RECORDED_AT } from '../recording.ts';

export const HOUR_MS = 3_600_000;
export const STORE = '/v1/store/rang-bhavan';

/** A browser: it sends back the cookies it got. */
export class Visitor {
  readonly cookies = new Map<string, string>();
  now: Date;

  constructor(side: Side | null = null, now = new Date(RECORDED_AT.getTime() + HOUR_MS)) {
    this.now = now;
    if (side) {
      this.cookies.set(SIDE_COOKIE, side);
    }
  }

  async send(method: string, path: string, body?: object): Promise<Response> {
    const response = await answer(
      new Request(`https://demo.test${path}`, {
        method,
        headers: { cookie: [...this.cookies].map((pair) => pair.join('=')).join('; ') },
        body: body && JSON.stringify(body),
      }),
      this.now,
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      this.cookies.set(name, value);
    }
    return response;
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.send('GET', path);
    if (!response.ok) {
      throw new Error(`${path} answered ${response.status}`);
    }
    return (await response.json()) as T;
  }
}

export const buyer = () => new Visitor(SIDE.BUYER);
export const organizer = () => new Visitor(SIDE.ORGANIZER);

export const eventNamed = async (visitor: Visitor, name: string) => {
  const { events } = await visitor.get<Json<Discovery>>(
    `/v1/discover?q=${encodeURIComponent(name)}`,
  );
  const event = events.find((found) => found.name === name);
  if (!event) {
    throw new Error(`${name} is not on Explore`);
  }
  return event;
};

/** The ids of the first free seats that a buyer could press. */
export const freeSeats = async (
  visitor: Visitor,
  eventId: string,
  count: number,
): Promise<string[]> => {
  const { sections } = await visitor.get<Json<SeatMap>>(`${STORE}/events/${eventId}/seatmap`);
  const { seatIds } = await visitor.get<{ firstIndex: number; seatIds: string[] }>(
    `${STORE}/events/${eventId}/sections/${sections.at(-1)!.id}/seats`,
  );
  const free: string[] = [];
  for (const id of seatIds) {
    const held = await new Visitor(SIDE.BUYER, visitor.now).send(
      'POST',
      `${STORE}/events/${eventId}/holds`,
      { seatIds: [id] },
    );
    if (held.ok) {
      free.push(id);
    }
    if (free.length === count) {
      return free;
    }
  }
  return free;
};

export const hold = async (
  visitor: Visitor,
  eventId: string,
  seatIds: string[],
): Promise<Json<HoldView>> =>
  (await (
    await visitor.send('POST', `${STORE}/events/${eventId}/holds`, { seatIds })
  ).json()) as Json<HoldView>;

export const startCheckout = async (
  visitor: Visitor,
  holdId: string,
): Promise<Json<CheckoutView>> =>
  (await (
    await visitor.send('POST', `${STORE}/holds/${holdId}/checkout`)
  ).json()) as Json<CheckoutView>;
