import { setTimeout as sleep } from 'node:timers/promises';
import { categoryOfType } from '@kataar/shared';
import { emptyRoom, type openLocalDatabase } from '../../api/test/fakes/local-database.ts';
import type { FakePaymentProviders } from '../../api/test/fakes/payment-providers.ts';
import { Person } from './client.ts';
import { indiaStores } from './india.ts';
import { openGates, sayMore, tellBuyers } from './know.ts';
import { hangPosters } from './pictures.ts';
import {
  type DemoShow,
  HARBOUR_SHOWS,
  inDays,
  SHOWS,
  SLOW_HANDS_SHOWS,
  THIRD_BELL_SHOWS,
} from './shows.ts';
import { tellVisitors } from './visits.ts';

type Database = ReturnType<typeof openLocalDatabase>;

/** How long after a start of the demo the queue opens: time to log in and join it. */
export const QUEUE_OPENS_MS = 5 * 60_000;

export const STORE = { name: 'Rang Bhavan Presents', slug: 'rang-bhavan' };

export const MEERA = new Person('Meera Rao', 'organizer@rang-bhavan.test');
export const ASHA = new Person('Asha Nair', 'buyer@rang-bhavan.test');
const TARA = new Person('Tara Bose', 'organizer@harbour-nights.test');
const STORES: { owner: Person; store: typeof STORE; shows: DemoShow[] }[] = [
  { owner: MEERA, store: STORE, shows: SHOWS },
  { owner: TARA, store: { name: 'Harbour Nights', slug: 'harbour-nights' }, shows: HARBOUR_SHOWS },
  {
    owner: new Person('Ritu Sen', 'organizer@third-bell.test'),
    store: { name: 'Third Bell Company', slug: 'third-bell' },
    shows: THIRD_BELL_SHOWS,
  },
  {
    owner: new Person('Arjun Hegde', 'organizer@slow-hands.test'),
    store: { name: 'Slow Hands Studio', slug: 'slow-hands' },
    shows: SLOW_HANDS_SHOWS,
  },
];
const TEAM = [
  { person: new Person('Dev Malhotra', 'events@rang-bhavan.test'), role: 'event_manager' },
  { person: new Person('Farah Khan', 'finance@rang-bhavan.test'), role: 'finance' },
  { person: new Person('Joseph Pinto', 'gate@rang-bhavan.test'), role: 'gate_staff' },
];
export const BUYERS = ['Kabir Sethi', 'Leela Menon', 'Imran Shaikh', 'Nisha Verma'].map(
  (name) => new Person(name, `${name.split(' ')[0]!.toLowerCase()}@buyers.test`),
);
/** Someone who has only ever typed a code has no name. */
const GUEST = new Person('', 'guest@buyers.test');

const CROWD = [...BUYERS, GUEST];

/** Of an event that says nothing else. */
const TICKETS_PER_ORDER = 10;
/** Between two of the events all over India. */
const PAUSE_MS = 150;

/** Has the buyer pay an order, and returns the payment's id. */
export type Pay = (orderId: string) => Promise<string>;

export interface Sale {
  orderId: string;
  checkoutId: string;
  paymentId: string;
}

/** A show on sale, and where the next free places are. */
export class Room {
  private next = 0;
  private readonly slug: string;
  private readonly eventId: string;
  private readonly pay: Pay;

  constructor(slug: string, eventId: string, pay: Pay) {
    this.slug = slug;
    this.eventId = eventId;
    this.pay = pay;
  }

  /** Holds places together, in the first section that has them. */
  async hold(buyer: Person, count: number): Promise<{ id: string; totalMinor: number }> {
    const store = `/v1/store/${this.slug}/events/${this.eventId}`;
    const { sections } = await buyer.call<{ sections: { id: string; kind: string }[] }>(store);
    for (const { id, kind } of sections) {
      if (kind === 'general_admission') {
        return buyer.call(`${store}/holds`, {
          seatIds: [],
          generalAdmission: [{ sectionId: id, quantity: count }],
        });
      }
      const { seatIds } = await buyer.call<{ seatIds: string[] }>(`${store}/sections/${id}/seats`);
      while (this.next + count <= seatIds.length) {
        const seats = seatIds.slice(this.next, this.next + count);
        this.next += count;
        const held = await buyer
          .call<{ id: string; totalMinor: number }>(`${store}/holds`, {
            seatIds: seats,
            generalAdmission: [],
          })
          .catch((error: unknown) => {
            if (String(error).includes('seats')) {
              return null;
            } // someone has them
            throw error;
          });
        if (held) {
          return held;
        }
      }
      this.next = 0;
    }
    throw new Error(`No ${count} places left for ${this.eventId}`);
  }

  openPayment(buyer: Person, holdId: string) {
    return buyer.call<{ id: string; clientParams: { orderId: string } }>(
      `/v1/store/${this.slug}/holds/${holdId}/checkout`,
      { provider: 'razorpay' },
    );
  }

  async sell(buyer: Person, count: number): Promise<Sale> {
    const { id, totalMinor } = await this.hold(buyer, count);
    if (totalMinor === 0) {
      await buyer.call(`/v1/store/${this.slug}/holds/${id}/claim`, {});
      return { orderId: id, checkoutId: '', paymentId: '' };
    }
    const checkout = await this.openPayment(buyer, id);
    return {
      orderId: id,
      checkoutId: checkout.id,
      paymentId: await this.pay(checkout.clientParams.orderId),
    };
  }
}

const refund = (owner: Person, { checkoutId }: Sale) =>
  owner.call(`/v1/checkouts/${checkoutId}/refund`, {});

const hasPassword = async (db: Database, { email }: Person) =>
  Boolean(
    (
      await db.query(
        `select 1 from account join "user" on "user".id = account.user_id where "user".email = $1 and account.password is not null`,
        [email],
      )
    ).rowCount,
  );

/** Everything the demo shows, made through the API, so tickets, ledger and audit log are true. A filled database only gets what it does not have yet. */
export const seed = async (
  db: Database,
  fake: FakePaymentProviders,
  pay: Pay,
  keepPending: Set<string>,
): Promise<void> => {
  if (!(await hasPassword(db, ASHA))) {
    await fill(db, fake, pay, keepPending);
  }
  await describeOlder(db);
  for (const { owner, store, shows } of STORES) {
    const known = await knownShows(db, store.slug);
    const missing = shows.filter((show) => !known.has(nameIn(show)));
    if (missing.length > 0) {
      process.stdout.write(`\nAdding ${missing.length} events to ${store.name}.\n`);
      for (const person of [owner, ...CROWD]) {
        await person.signIn();
      }
      const sales: string[] = [];
      await openStore(db, owner, store, missing, pay, sales);
      await spreadOverTime(db, sales);
    }
    if (!(await hasPassword(db, owner))) {
      await owner.setPassword();
    }
  }
  await tellBuyers(
    db,
    STORES.map(({ store }) => store.slug),
  );
  await tellVisitors(
    db,
    STORES.map(({ store }) => store.slug),
  );
  await sayMore(
    db,
    STORES.flatMap(({ shows }) => shows.map(({ description }) => description)),
  );
  for (const { owner, store, shows } of STORES) {
    await hangPosters(
      db,
      owner,
      store.slug,
      shows.map(({ name }) => name),
      2,
    );
  }
};

/** Hundreds of events all over India. It takes some minutes, so the demo does not wait for it. */
export const fillIndia = async (db: Database, pay: Pay): Promise<void> => {
  for (const { person, shows, ...store } of indiaStores()) {
    const known = await knownShows(db, store.slug);
    const missing = shows.filter((show) => !known.has(nameIn(show)));
    if (missing.length === 0) {
      continue;
    }
    process.stdout.write(`Adding ${missing.length} events to ${store.name}.\n`);
    const owner = await new Person(person, `organizer@${store.slug}.test`).signIn();
    // Slowly: all pages of the website share the requests a minute that this computer has
    await openStore(db, owner, store, missing, pay, [], PAUSE_MS);
    await publishOverTime(db, store.slug);
    if (!(await hasPassword(db, owner))) {
      await owner.setPassword();
    }
  }
  await tellBuyers(
    db,
    indiaStores().map(({ slug }) => slug),
  );
  await tellVisitors(
    db,
    indiaStores().map(({ slug }) => slug),
  );
  await sayMore(
    db,
    indiaStores().flatMap(({ shows }) => shows.map(({ description }) => description)),
  );
  for (const { person, slug, shows } of indiaStores()) {
    await hangPosters(
      db,
      new Person(person, `organizer@${slug}.test`),
      slug,
      shows.map(({ name }) => name),
      6,
    );
  }
  await db.query('analyze');
};

/** Two events can have one name in two cities. */
const nameIn = ({ name, city }: { name: string; city: string | null }) => `${name}, ${city}`;

/** The store's events with their ids. */
const knownShows = async (db: Database, slug: string): Promise<Map<string, string>> => {
  const { rows } = await db.query<{ id: string; name: string; city: string | null }>(
    'select events.id, events.name, venues.city from events join venues on venues.id = events.venue_id join organization on organization.id = events.org_id where slug = $1',
    [slug],
  );
  return new Map(rows.map((row) => [nameIn(row), row.id]));
};

/** Creates the store if need be, and the shows it does not have, with their first orders. */
const openStore = async (
  db: Database,
  owner: Person,
  store: typeof STORE,
  shows: DemoShow[],
  pay: Pay,
  sales: string[],
  pauseMs = 0,
): Promise<(name: string) => Room> => {
  const { organizations } = await owner.call<{ organizations: { slug: string }[] }>('/v1/account');
  if (!organizations.some(({ slug }) => slug === store.slug)) {
    await owner.call('/v1/auth/organization/create', store);
  }
  const known = await knownShows(db, store.slug);
  const rooms = new Map<string, Room>();
  for (const show of shows) {
    const existing = known.get(nameIn(show));
    const room = new Room(store.slug, existing ?? (await openShow(owner, show, pay, sales)), pay);
    rooms.set(show.name, room);
    if (!existing && show.orders) {
      await sellOut(room, show.orders.tickets, show.orders.each, sales);
    }
    await sleep(pauseMs);
  }
  return (name) => rooms.get(name)!;
};

/** The new events of a store, as if they had come in over the last month. */
const publishOverTime = async (db: Database, slug: string): Promise<void> => {
  await db.query(
    `with new as (
       select events.id, now() - interval '30 days' * power(random(), 2) as at from events join organization on organization.id = events.org_id
       where slug = $1 and published_at > now() - interval '1 hour'
     )
     update events set published_at = new.at, created_at = new.at from new where events.id = new.id`,
    [slug],
  );
};

const sellOut = async (
  room: Room,
  tickets: number,
  each: number,
  sales: string[],
): Promise<void> => {
  for (let sold = 0, i = 0; sold < tickets; sold += each, i++) {
    sales.push((await room.sell(CROWD[i % CROWD.length]!, Math.min(each, tickets - sold))).orderId);
  }
};

/** Events made before events had a type, a description and a city. */
const describeOlder = async (db: Database): Promise<void> => {
  for (const { store, shows } of STORES) {
    for (const { name, type, suggestedType, description, city } of shows) {
      const { rows } = await db.query<{ venue_id: string }>(
        `update events set category = $3, type = $4, suggested_type = $5, description = coalesce(events.description, $6) from organization
         where organization.id = events.org_id and slug = $1 and events.name = $2 and events.type is null and events.suggested_type is null returning events.venue_id`,
        [store.slug, name, type ? categoryOfType(type) : 'other', type, suggestedType, description],
      );
      await db.query('update venues set city = $2 where id = any($1::uuid[]) and city is null', [
        rows.map((row) => row.venue_id),
        city,
      ]);
    }
  }
};

/** A database without the demo's people. */
const fill = async (
  db: Database,
  fake: FakePaymentProviders,
  pay: Pay,
  keepPending: Set<string>,
): Promise<void> => {
  process.stdout.write('\nFilling the demo stores. This takes a minute or two, once.\n');

  for (const person of [MEERA, TARA, ASHA, ...CROWD, ...TEAM.map(({ person: member }) => member)]) {
    await person.signIn();
  }
  const sales: string[] = [];
  const [ours, theirs] = STORES;
  const room = await openStore(db, MEERA, STORE, ours!.shows, pay, sales);
  const harbour = await openStore(db, TARA, theirs!.store, theirs!.shows, pay, sales);
  const sell = (to: Room, tickets: number, each: number) => sellOut(to, tickets, each, sales);

  const past = [await room('Monsoon Jazz').sell(ASHA, 2)];
  for (let i = 0; i < 13; i++) {
    past.push(await room('Monsoon Jazz').sell(CROWD[i % CROWD.length]!, 3));
  }
  await refund(MEERA, past[5]!);
  await moveToPast(
    db,
    'Monsoon Jazz',
    past.map(({ orderId }) => orderId),
  );

  await sell(room('Vinyl Night'), 40, 4);
  await sell(room('Ghazals in the Round'), 55, 4);
  await sell(harbour('Sufi by the Sea'), 12, 3);
  await sell(harbour('Late Ferry Disco'), 6, 2);
  const kathak = room('Kathak by Candlelight');
  const [sentBack, onItsWay] = [await kathak.sell(ASHA, 2), await kathak.sell(ASHA, 1)];
  await sell(kathak, 12, 2);
  // The payment company has never heard of this payment, so it refuses to return it
  const refused = await kathak.sell(BUYERS[3]!, 2);
  fake.payments.delete(refused.paymentId);
  keepPending.add(onItsWay.paymentId);
  for (const sale of [sentBack, onItsWay, refused]) {
    await refund(MEERA, sale);
  }
  await payTooLate(db, room('Mumbai v Chennai'), BUYERS[2]!, pay);
  await sell(room('Open Mic Sunday'), 8, 2);
  sales.push(sentBack.orderId, onItsWay.orderId, refused.orderId);
  sales.push(
    (await room('Open Mic Sunday').sell(ASHA, 1)).orderId,
    (await harbour('Sufi by the Sea').sell(ASHA, 1)).orderId,
  );
  await sell(room('Midnight Qawwali'), 24, 3);
  sales.push((await room('Midnight Qawwali').sell(ASHA, 2)).orderId);
  await spreadOverTime(db, sales);

  for (const { person, role } of TEAM) {
    const { id } = await MEERA.call<{ id: string }>('/v1/auth/organization/invite-member', {
      email: person.email,
      role,
    });
    await person.call('/v1/auth/organization/accept-invitation', { invitationId: id });
    await person.setPassword();
  }
  await MEERA.setPassword();
  // Last: this is how the next start knows that everything is there
  await ASHA.setPassword();
};

/** What runs out while nobody is looking, renewed at every start. */
export const freshen = async (db: Database, pay: Pay): Promise<void> => {
  await Promise.all([MEERA.signIn(), ASHA.signIn()]);
  await MEERA.call('/v1/auth/organization/invite-member', {
    email: 'support@rang-bhavan.test',
    role: 'support',
    resend: true,
  });
  await addWebhook(db);
  await openGates(MEERA);
  // Load tests leave their shows on sale, and buyers would find them between the real ones
  await db.query(
    `update events set status = 'closed' where status = 'on_sale' and org_id in (select id from organization where slug ~ '^(load|viewers)-[0-9]+$')`,
  );
  await reopenQueue(db);
  await db.query('update events set hold_ttl_seconds = 3600 where id = $1', [
    await eventNamed('Garba on the Pier'),
  ]);
  // Refused while the one from an earlier start is still running
  await new Room(STORE.slug, await eventNamed('Garba on the Pier'), pay)
    .hold(ASHA, 2)
    .catch(() => null);
};

/** Through the database, because sales that have opened cannot be opened again. */
const reopenQueue = async (db: Database): Promise<void> => {
  for (const { name } of SHOWS.filter(({ queue }) => queue)) {
    const eventId = await eventNamed(name);
    await db.query('update events set sales_open_at = $2 where id = $1', [
      eventId,
      new Date(Date.now() + QUEUE_OPENS_MS),
    ]);
    await emptyRoom(eventId);
  }
};

/** An address that nothing answers at, with a message in every state. What sells from now on joins them, and waits. */
const addWebhook = async (db: Database): Promise<void> => {
  const { data } = await MEERA.call<{ data: unknown[] }>('/v1/webhooks');
  if (data.length > 0) {
    return;
  }
  const { id } = await MEERA.call<{ id: string }>('/v1/webhooks', {
    url: 'https://tills.rang-bhavan.test/kataar',
    events: ['booking.confirmed', 'booking.cancelled'],
  });
  const past = [
    { state: 'failed', tries: 13, status: 503, ago: '4 days' },
    { state: 'delivered', tries: 1, status: 200, ago: '2 days' },
    { state: 'delivered', tries: 2, status: 204, ago: '3 hours' },
  ];
  for (const { state, tries, status, ago } of past) {
    const sent = await MEERA.call<{ id: string }>(`/v1/webhooks/${id}/test`, {});
    await db.query('delete from webhook_queue where delivery_id = $1', [sent.id]);
    await db.query(
      `update webhook_deliveries set state = $2, tries = $3, response_status = $4, created_at = now() - $5::interval, tried_at = now() - $5::interval where id = $1`,
      [sent.id, state, tries, status, ago],
    );
  }
  await MEERA.call(`/v1/webhooks/${id}/test`, {});
};

export const eventNamed = async (name: string): Promise<string> => {
  const { shows } = await MEERA.call<{ shows: { id: string; name: string }[] }>(
    '/v1/events?limit=100',
  );
  return shows.find((show) => show.name === name)!.id;
};

/** Creates the show with its first groups of guests, and returns its id. */
const openShow = async (
  owner: Person,
  show: DemoShow,
  pay: Pay,
  sales: string[],
): Promise<string> => {
  const {
    name,
    type,
    suggestedType,
    description,
    people,
    startsAt,
    moreDates,
    days = 1,
    hours = 3,
    doorsHours,
    venue,
    groupsSold,
    boxOffice = 0,
    perPerson,
    draft,
    queue,
    opensInDays,
    batches,
  } = show;
  const fromStart = (hour: number) =>
    new Date(Date.parse(startsAt) + hour * 3_600_000).toISOString();
  const endsAt = fromStart((days - 1) * 24 + hours);
  const { sections } = venue;
  const created = await openVenue(owner, show);
  const byPrice = Map.groupBy(sections.entries(), ([, { priceMinor }]) => priceMinor);
  const event = await owner.call<{ id: string }>('/v1/events', {
    venueId: created.id,
    name,
    type,
    suggestedType,
    description,
    ...people,
    startsAt,
    endsAt,
    moreDates: moreDates?.map((date) => ({
      startsAt: date,
      endsAt: new Date(Date.parse(date) + hours * 3_600_000).toISOString(),
    })),
    endIsGuess: draft,
    doorsAt: doorsHours && fromStart(-doorsHours),
    salesEndAt: days > 1 ? endsAt : undefined,
    waitingRoom: queue,
    maxTicketsPerPerson: perPerson,
    salesOpenAt: opensInDays && inDays(opensInDays, 12),
    ticketTypes: [...byPrice].map(([priceMinor, group]) => ({
      name: group[0]![1].name.split(' ')[0],
      priceMinor,
      currency: 'INR',
      sectionIds: group.map(([i]) => created.sections[i]!.id),
      batches: batches && [...batches, { name: 'Regular', priceMinor }],
    })),
  });
  if (draft) {
    return event.id;
  }
  await owner.call(`/v1/events/${event.id}/publish?dates=coming`, {});

  // Groups of eight next to each other, sold at the box office, spread over the house
  for (let group = 0; group < groupsSold; group++) {
    const section = created.sections[(group * 7) % created.sections.length]!;
    const { seats } = await owner.call<{ seats: { seatId: string }[] }>(
      `/v1/events/${event.id}/seats?sectionId=${section.id}`,
    );
    const from = (group * 53) % (seats.length - 8);
    const hold = await owner
      .call<{ id: string }>(`/v1/events/${event.id}/holds`, {
        seatIds: seats.slice(from, from + 8).map(({ seatId }) => seatId),
        generalAdmission: [],
      })
      .catch(() => null);
    if (!hold) {
      continue;
    } // overlaps an earlier group
    // Every fourth group paid in cash
    if (sections[0]!.priceMinor === 0 || group % 4 === 3) {
      await owner.call(`/v1/holds/${hold.id}/confirm`, {});
    } else {
      await pay(
        (
          await owner.call<{ clientParams: { orderId: string } }>(`/v1/holds/${hold.id}/checkout`, {
            provider: 'razorpay',
          })
        ).clientParams.orderId,
      );
    }
    sales.push(hold.id);
  }
  for (let left = boxOffice; left > 0; left -= TICKETS_PER_ORDER) {
    const generalAdmission = [
      { sectionId: created.sections[0]!.id, quantity: Math.min(left, TICKETS_PER_ORDER) },
    ];
    const hold = await owner.call<{ id: string }>(`/v1/events/${event.id}/holds`, {
      seatIds: [],
      generalAdmission,
    });
    await owner.call(`/v1/holds/${hold.id}/confirm`, {});
  }
  return event.id;
};

interface OpenVenue {
  id: string;
  name: string;
  city: string | null;
  capacity: number;
  sections: { id: string }[];
}

/** Two shows in one house share its venue, unless it is furnished differently. */
const openVenue = async (
  owner: Person,
  { venueName, city, venue: { stage, sections } }: DemoShow,
): Promise<OpenVenue> => {
  const capacity = sections.reduce(
    (sum, { capacity: standing, rows }) =>
      sum +
      (Number(standing) ||
        (rows as { seats: number }[]).reduce((seats, row) => seats + row.seats, 0)),
    0,
  );
  const { venues } = await owner.call<{ venues: OpenVenue[] }>('/v1/venues');
  const same = venues.find(
    (known) => known.name === venueName && known.city === city && known.capacity === capacity,
  );
  if (same) {
    return same;
  }
  return owner.call('/v1/venues', {
    name: venueName,
    city,
    timezone: 'Asia/Kolkata',
    stage,
    sections: sections.map(({ priceMinor: _price, ...section }) => section),
  });
};

/** The show was three weeks ago, and its tickets sold in the weeks before. */
const moveToPast = async (db: Database, name: string, orders: string[]): Promise<void> => {
  await db.query(
    `update events set starts_at = starts_at - interval '24 days', ends_at = ends_at - interval '24 days', doors_at = doors_at - interval '24 days', published_at = now() - interval '50 days', created_at = now() - interval '51 days'
     where name = $1 and id in (select event_id from holds where id = any($2::uuid[]))`,
    [name, orders],
  );
  await db.query(
    `update bookings set created_at = now() - interval '24 days' - (array_position($1::uuid[], hold_id) * interval '37 hours') where hold_id = any($1::uuid[])`,
    [orders.toReversed()],
  );
};

/** The newest in the last minutes, the oldest three weeks ago. */
const spreadOverTime = async (db: Database, orders: string[]): Promise<void> => {
  await db.query(
    `with placed as (select id, row_number() over (order by id desc)::float / count(*) over () as age from holds where id = any($1::uuid[]))
     update bookings set created_at = now() - interval '20 days' * power(placed.age, 2) from placed where hold_id = placed.id`,
    [orders],
  );
  await db.query(
    `update events set published_at = now() - interval '21 days' where status = 'on_sale' and starts_at > now() and id in (select event_id from holds where id = any($1::uuid[]))`,
    [orders],
  );
};

/** The buyer pays after their seats were let go, so the money goes straight back. */
const payTooLate = async (db: Database, room: Room, buyer: Person, pay: Pay): Promise<void> => {
  const { id } = await room.hold(buyer, 2);
  const { clientParams } = await room.openPayment(buyer, id);
  await db.query(`update holds set expires_at = now() - interval '1 minute' where id = $1`, [id]);
  await db.query(
    `update event_seats set hold_expires_at = now() - interval '1 minute' where hold_id = $1`,
    [id],
  );
  await pay(clientParams.orderId);
};
