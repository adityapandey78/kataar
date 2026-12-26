import { and, eq, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY,
  EVENT_STATUS,
  EVENT_STATUSES,
  type EventType,
  type Language,
  type Level,
  MAX_AGE,
  MEDIA_FILE_STATUS,
  MIN_AGE,
  type Placement,
  SECTION_KINDS,
  type Setting,
  type Stage,
  type WeatherPlan,
} from '@kataar/shared';
import { PERSON_KINDS } from '@/common/constants/people.js';
import { mediaFiles } from '@/common/db/schema/media.js';
import { publicReads, tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

// Lists are ordered by id: uuidv7 ids sort in creation order.
// Where a client sends an id (venue, section), the foreign key includes org_id, so a row can never point at another
// organization's data, even if application code forgets to check.

/** Both or neither: half a point is nowhere. */
const point = () => ({
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
});
const pointCheck = (
  name: string,
  { latitude, longitude }: Record<'latitude' | 'longitude', AnyPgColumn>,
) =>
  check(
    name,
    sql`(${latitude} is null) = (${longitude} is null) and ${latitude} between -90 and 90 and ${longitude} between -180 and 180`,
  );

export const venues = pgTable(
  'venues',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    name: text('name').notNull(),
    city: text('city'),
    address: text('address'),
    ...point(),
    timezone: text('timezone').notNull(),
    capacity: integer('capacity').notNull(),
    stage: jsonb('stage').$type<Stage>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('venues_org_id_unique').on(table.orgId, table.id),
    pointCheck('venues_point_whole', table),
    tenantIsolation(table.orgId),
    // The inner table's own policy leaves only published events
    publicReads(sql`exists (select 1 from events where events.venue_id = ${table.id})`),
  ],
);

export const sectionKind = pgEnum('section_kind', SECTION_KINDS);

/** The ways into a venue. */
export const venueGates = pgTable(
  'venue_gates',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    venueId: uuid('venue_id').notNull(),
    name: text('name').notNull(),
    ...point(),
    note: text('note'),
  },
  (table) => [
    foreignKey({
      name: 'venue_gates_venue_same_org_fk',
      columns: [table.orgId, table.venueId],
      foreignColumns: [venues.orgId, venues.id],
    }).onDelete('cascade'),
    index('venue_gates_venue_idx').on(table.venueId),
    pointCheck('venue_gates_point_whole', table),
    tenantIsolation(table.orgId),
  ],
);

export const venueSections = pgTable(
  'venue_sections',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: sectionKind('kind').notNull(),
    capacity: integer('capacity').notNull(),
    // Null for every section of a venue without a map.
    placement: jsonb('placement').$type<Placement>(),
    /** Never sent by a client: a gate is given its sections, which are checked against the venue. */
    gateId: uuid('gate_id').references(() => venueGates.id, { onDelete: 'set null' }),
  },
  (table) => [
    unique('venue_sections_org_id_unique').on(table.orgId, table.id),
    unique('venue_sections_name_unique').on(table.venueId, table.name),
    index('venue_sections_gate_idx').on(table.gateId),
    check('venue_sections_capacity_positive', sql`${table.capacity} > 0`),
    tenantIsolation(table.orgId),
  ],
);

export const venueSeats = pgTable(
  'venue_seats',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => venueSections.id, { onDelete: 'cascade' }),
    rowLabel: text('row_label').notNull(),
    seatNumber: integer('seat_number').notNull(),
  },
  (table) => [
    unique('venue_seats_position_unique').on(table.sectionId, table.rowLabel, table.seatNumber),
    tenantIsolation(table.orgId),
  ],
);

export const eventStatus = pgEnum('event_status', EVENT_STATUSES);

export const eventCategory = pgEnum('event_category', EVENT_CATEGORIES);

const things = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'`);

export const events = pgTable(
  'events',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    /**
     * The same for all dates of a series: the id of the date it was made from. No foreign key, because that one can be deleted as a draft,
     * and the address of the series, which buyers have, must go on leading to the others. All of them share the last twelve digits of
     * their id, which their drawn poster is made of.
     */
    seriesId: uuid('series_id'),
    /** A ticket for all dates of its series. It is no date of it, and no card of its own. */
    isPass: boolean('is_pass').notNull().default(false),
    venueId: uuid('venue_id').notNull(),
    /** Null: all places of the venue. Otherwise the sum of its sections, because buyers' lists may not read those. */
    capacity: integer('capacity'),
    name: text('name').notNull(),
    /** Null: we draw one. Its size stands here too, so that the lists of buyers need not look it up. */
    posterId: uuid('poster_id'),
    posterWidth: integer('poster_width'),
    posterHeight: integer('poster_height'),
    /** Its size and length are in `media_files`: only the event's own page shows it. */
    videoId: uuid('video_id'),
    /** What is said in the video. */
    videoWords: text('video_words'),
    description: text('description'),
    /** Follows from the type when there is one, and is stored so that lists can ask for it. */
    category: eventCategory('category').notNull().default(EVENT_CATEGORY.OTHER),
    /** Text and not an enum, so that a new type needs no migration. Null: it never said, or none of ours fits. */
    type: text('type').$type<EventType>(),
    /** What its organizer calls it when no type fits. Never shown to buyers. */
    suggestedType: text('suggested_type'),
    /** Null: all ages, or nobody said (`allAges`). */
    minAge: integer('min_age'),
    /** Its organizer has said that everybody may come. An age that was said later counts more. */
    allAges: boolean('all_ages').notNull().default(false),
    languages: text('languages')
      .array()
      .$type<Language[]>()
      .notNull()
      .default(sql`'{}'`),
    terms: text('terms'),
    /** From `event_people`, in the same transaction: Explore finds events by them, and only by them, without reading that table. */
    performerNames: text('performer_names')
      .array()
      .notNull()
      .default(sql`'{}'`),
    // What `Visit` says of each. Text like the type, so that a new word needs no migration
    level: text('level').$type<Level>(),
    included: things('included'),
    notIncluded: things('not_included'),
    bring: things('bring'),
    weather: text('weather').$type<WeatherPlan>(),
    openingHours: text('opening_hours'),
    setting: text('setting').$type<Setting>(),
    forChildren: boolean('for_children'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    /** Days later for several days on one ticket. Null: nobody said (`endOf`). */
    endsAt: timestamp('ends_at', { withTimezone: true }),
    /** A form filled the end in, and nobody has said yet that it is right. */
    endIsGuess: boolean('end_is_guess').notNull().default(false),
    /** When people may come in. */
    doorsAt: timestamp('doors_at', { withTimezone: true }),
    status: eventStatus('status').notNull().default(EVENT_STATUS.DRAFT),
    holdTtlSeconds: integer('hold_ttl_seconds').notNull(),
    maxTicketsPerHold: integer('max_tickets_per_hold').notNull(),
    /** For all orders of one buyer together. Null: no limit. */
    maxTicketsPerPerson: integer('max_tickets_per_person'),
    /** Null: as soon as it is published. */
    salesOpenAt: timestamp('sales_open_at', { withTimezone: true }),
    /** Of online sales. Null: when it starts (`salesEndOf`). */
    salesEndAt: timestamp('sales_end_at', { withTimezone: true }),
    waitingRoom: boolean('waiting_room').notNull().default(false),
    /** Its organizer wants it there. Whether it is there: `mayBeOnExplore`. */
    onExplore: boolean('on_explore').notNull().default(true),
    /** Why Kataar took it off Explore. Null: we did not. */
    takenOffBecause: text('taken_off_because'),
    /** Somebody at Kataar has put it on the shelf "Picked by Kataar". Whether it stands there: `ShelvesService`. */
    pickedAt: timestamp('picked_at', { withTimezone: true }),
    /** Why Kataar stopped its sales, and what they were before. Meanwhile it is closed like any other, so nothing that sells has to know. */
    stoppedBecause: text('stopped_because'),
    statusBeforeStop: eventStatus('status_before_stop'),
    /** When its organizer called it off, for good. It is closed like any other too, so nothing that sells has to know. */
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('events_org_idx').on(table.orgId),
    // By the end of sales, so that Explore passes over everything that was sold before
    index('events_selling_idx')
      .on(sql`coalesce(${table.salesEndAt}, ${table.startsAt})`)
      .where(sql`${table.status} = 'on_sale'`),
    index('events_venue_idx').on(table.venueId),
    index('events_series_idx')
      .on(table.seriesId, table.startsAt)
      .where(sql`${table.seriesId} is not null`),
    index('events_poster_idx')
      .on(table.posterId)
      .where(sql`${table.posterId} is not null`),
    index('events_video_idx')
      .on(table.videoId)
      .where(sql`${table.videoId} is not null`),
    unique('events_org_id_unique').on(table.orgId, table.id),
    foreignKey({
      name: 'events_venue_same_org_fk',
      columns: [table.orgId, table.venueId],
      foreignColumns: [venues.orgId, venues.id],
    }),
    foreignKey({
      name: 'events_poster_same_org_fk',
      columns: [table.orgId, table.posterId],
      foreignColumns: [mediaFiles.orgId, mediaFiles.id],
    }),
    foreignKey({
      name: 'events_video_same_org_fk',
      columns: [table.orgId, table.videoId],
      foreignColumns: [mediaFiles.orgId, mediaFiles.id],
    }),
    check(
      'events_words_of_video',
      sql`${table.videoId} is not null or ${table.videoWords} is null`,
    ),
    check('events_pass_of_series', sql`${table.seriesId} is not null or not ${table.isPass}`),
    check('events_capacity_positive', sql`${table.capacity} > 0`),
    check(
      'events_poster_with_size',
      sql`num_nulls(${table.posterId}, ${table.posterWidth}, ${table.posterHeight}) in (0, 3)`,
    ),
    check('events_sales_open_before_start', sql`${table.salesOpenAt} < ${table.startsAt}`),
    check('events_end_after_start', sql`${table.endsAt} > ${table.startsAt}`),
    check('events_doors_before_start', sql`${table.doorsAt} <= ${table.startsAt}`),
    check(
      'events_sales_end_in_time',
      sql`${table.salesEndAt} <= coalesce(${table.endsAt}, ${table.startsAt}) and ${table.salesEndAt} > coalesce(${table.salesOpenAt}, '-infinity')`,
    ),
    check(
      'events_type_or_suggestion',
      sql`${table.type} is null or ${table.suggestedType} is null`,
    ),
    check(
      'events_min_age_range',
      sql`${table.minAge} between ${sql.raw(`${MIN_AGE} and ${MAX_AGE}`)}`,
    ),
    check('events_hold_ttl_range', sql`${table.holdTtlSeconds} between 60 and 3600`),
    check('events_max_tickets_range', sql`${table.maxTicketsPerHold} between 1 and 50`),
    check(
      'events_person_limit_range',
      sql`${table.maxTicketsPerPerson} between ${table.maxTicketsPerHold} and 50`,
    ),
    check(
      'events_stopped_is_closed',
      sql`num_nulls(${table.stoppedBecause}, ${table.statusBeforeStop}) in (0, 2) and (${table.stoppedBecause} is null or ${table.status} = 'closed')`,
    ),
    // Also for a server of the version before, which would open its sales again
    check(
      'events_cancelled_is_closed',
      sql`${table.cancelledAt} is null or ${table.status} = 'closed'`,
    ),
    tenantIsolation(table.orgId),
    publicReads(sql`${table.status} <> 'draft'`),
  ],
);

/**
 * Each time a published event was given another start. Kept, because whoever began to buy before that is told, and may give the tickets
 * back for a while, and because its money waits for the latest end it ever had. "Before" goes by the ids, which the database hands out in
 * order (`uuidv7`): the clocks of two servers may differ.
 */
export const eventMoves = pgTable(
  'event_moves',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id').notNull(),
    startsAtBefore: timestamp('starts_at_before', { withTimezone: true }).notNull(),
    /** When it would have been over (`endOf`). */
    endsAtBefore: timestamp('ends_at_before', { withTimezone: true }).notNull(),
    movedAt: timestamp('moved_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'event_moves_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    index('event_moves_event_idx').on(table.eventId, table.id),
    tenantIsolation(table.orgId),
  ],
);

/** How many places an event sells. Asked of events with their venue. */
export const capacityOf = sql<number>`coalesce(${events.capacity}, ${venues.capacity})`.mapWith(
  Number,
);

/** What people read who take part in an event or drop in to it (`Visit`). */
export const visitOf = ({
  level,
  included,
  notIncluded,
  bring,
  weather,
  openingHours,
  setting,
  forChildren,
}: typeof events) => ({
  level,
  included,
  notIncluded,
  bring,
  weather,
  openingHours,
  setting,
  forChildren,
});

/** What the address of an event's poster is made of (`MediaStorage.toPicture`). */
export const posterOf = ({ posterId, posterWidth, posterHeight }: typeof events) => ({
  id: posterId,
  width: posterWidth,
  height: posterHeight,
});

/** What of a video is in `media_files`. */
export const videoFile = {
  id: mediaFiles.id,
  publishedAs: mediaFiles.publishedAs,
  width: mediaFiles.width,
  height: mediaFiles.height,
  seconds: mediaFiles.seconds,
};
/** The same as `posterOf` for its video: asked of events with that beside them (`isItsVideo`). */
export const videoOf = ({ videoWords }: typeof events) => ({ ...videoFile, words: videoWords });
/** How that is beside them. Only what is ready: a video that Kataar took down is gone for everybody at once, whoever still names it. */
export const isItsVideo = and(
  eq(mediaFiles.id, events.videoId),
  eq(mediaFiles.status, MEDIA_FILE_STATUS.READY),
);

export const ticketTypes = pgTable(
  'ticket_types',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
  },
  (table) => [
    unique('ticket_types_name_unique').on(table.eventId, table.name),
    check('ticket_types_price_non_negative', sql`${table.priceMinor} >= 0`),
    check('ticket_types_currency_iso', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    tenantIsolation(table.orgId),
    publicReads(sql`exists (select 1 from events where events.id = ${table.eventId})`),
  ],
);

/** Tickets of one type that go on sale together, one batch after the other (docs/decisions/phase-5.5.md, D2). A type without any sells all of its tickets at its own price. */
export const ticketBatches = pgTable(
  'ticket_batches',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    ticketTypeId: uuid('ticket_type_id')
      .notNull()
      .references(() => ticketTypes.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    // In its type's currency. Of the last one: its type's price.
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    // Null: as soon as the one before is over.
    opensAt: timestamp('opens_at', { withTimezone: true }),
    // Null for the last one, which sells the rest.
    endsAt: timestamp('ends_at', { withTimezone: true }),
    // Counted in batch_buckets. Null: no number, as for the last one.
    quantity: integer('quantity'),
    // Since when all of them are sold or held. Empty again when a hold gives some back.
    fullAt: timestamp('full_at', { withTimezone: true }),
  },
  (table) => [
    unique('ticket_batches_position_unique').on(table.eventId, table.ticketTypeId, table.position),
    check('ticket_batches_price_non_negative', sql`${table.priceMinor} >= 0`),
    check('ticket_batches_end_after_opening', sql`${table.endsAt} > ${table.opensAt}`),
    check('ticket_batches_quantity_positive', sql`${table.quantity} > 0`),
    check(
      'ticket_batches_full_has_quantity',
      sql`${table.fullAt} is null or ${table.quantity} is not null`,
    ),
    tenantIsolation(table.orgId),
    publicReads(sql`exists (select 1 from events where events.id = ${table.eventId})`),
  ],
);

/** Which ticket type (price) each venue section is sold under, for one event. */
export const eventSections = pgTable(
  'event_sections',
  {
    orgId: tenantOrgId(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id').notNull(),
    ticketTypeId: uuid('ticket_type_id')
      .notNull()
      .references(() => ticketTypes.id, { onDelete: 'cascade' }),
    /** Of a standing section, when fewer are sold than it holds. */
    places: integer('places'),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.sectionId] }),
    check('event_sections_places_positive', sql`${table.places} > 0`),
    foreignKey({
      name: 'event_sections_section_same_org_fk',
      columns: [table.orgId, table.sectionId],
      foreignColumns: [venueSections.orgId, venueSections.id],
    }),
    tenantIsolation(table.orgId),
  ],
);

/** How many places an event sells in one section. Asked of its sections with those of the venue. */
export const placesOf =
  sql<number>`coalesce(${eventSections.places}, ${venueSections.capacity})`.mapWith(Number);
export const personKind = pgEnum('person_kind', PERSON_KINDS);

/** Who is on stage, and who pays for it. Not open to buyers' lists: names of a draft are nobody's business, and Explore has `events.performer_names`. */
export const eventPeople = pgTable(
  'event_people',
  {
    orgId: tenantOrgId(),
    eventId: uuid('event_id').notNull(),
    /** Stays when the list is saved again, and is copied to new dates of a series. A date that had this name already keeps its own, so an id counts for one event only. */
    id: uuid('id').notNull(),
    kind: personKind('kind').notNull(),
    /** From 0, for each kind. */
    position: integer('position').notNull(),
    name: text('name').notNull(),
    role: text('role'),
    /** Null: we draw one. With its size, as for posters. */
    pictureId: uuid('picture_id'),
    pictureWidth: integer('picture_width'),
    pictureHeight: integer('picture_height'),
    /** Of a sponsor. */
    link: text('link'),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.id] }),
    foreignKey({
      name: 'event_people_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'event_people_picture_same_org_fk',
      columns: [table.orgId, table.pictureId],
      foreignColumns: [mediaFiles.orgId, mediaFiles.id],
    }),
    index('event_people_picture_idx')
      .on(table.pictureId)
      .where(sql`${table.pictureId} is not null`),
    check(
      'event_people_picture_with_size',
      sql`num_nulls(${table.pictureId}, ${table.pictureWidth}, ${table.pictureHeight}) in (0, 3)`,
    ),
    check(
      'event_people_link_of_sponsor',
      sql`${table.link} is null or (${table.kind} = 'sponsor' and ${table.link} ~* '^https://')`,
    ),
    tenantIsolation(table.orgId),
  ],
);
