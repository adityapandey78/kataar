import {
  type AddedDates,
  BATCH_CHANGES,
  type BatchSales,
  type CheckFigures,
  CHECKOUT_STATUSES,
  type CheckoutView,
  type Coordinates,
  DATE_SCOPES,
  EVENT_CATEGORIES,
  EVENT_GROUPINGS,
  EVENT_STATUSES,
  EVENT_TYPES,
  type EventAvailability,
  type EventCancellation,
  type EventSetup,
  EXPLORE_STATES,
  type ExploreAnswer,
  ExplorePlace,
  type ExploreStanding,
  type FairnessReport,
  type Greeting,
  GREETING_STATES,
  HOLD_STATUSES,
  LANGUAGES,
  LISTING_PART,
  MAP_EDGE,
  MAX_ADDRESS,
  MAX_AGE,
  MAX_BATCHES,
  MAX_BUYER_NAME,
  MAX_CITY,
  MAX_EVENT_DESCRIPTION,
  MAX_EVENT_NAME,
  MAX_GATE_NAME,
  MAX_GATE_NOTE,
  MAX_GATES,
  MAX_LANGUAGES,
  MAX_PERFORMER_NAME,
  MAX_PERFORMER_ROLE,
  MAX_PERFORMERS,
  MAX_PICTURE_BYTES,
  MAX_SECTION_NAME,
  MAX_SECTIONS,
  MAX_SERIES_DATES,
  MAX_SPONSORS,
  MAX_STAGE_LABEL,
  MAX_SUGGESTED_TYPE,
  MAX_TERMS,
  MAX_TICKET_NAME,
  MAX_TICKET_TYPES,
  MAX_VENUE_CAPACITY,
  MAX_VENUE_NAME,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  MAX_VIDEO_WORDS,
  MAX_WEB_ADDRESS,
  MEDIA_FILE_STATUS,
  MIN_AGE,
  type MoneyView,
  type NewGreeting,
  type NewPicture,
  type NewVideo,
  ORDER_STATUSES,
  type OrderList,
  type OrderRow,
  type OrderView,
  PAID_BY_OPTIONS,
  PAYMENT_PROVIDER_NAMES,
  type Payout,
  PAYOUT_ACCOUNT_STATUSES,
  PAYOUT_STATUSES,
  type PayoutAccount,
  type PayoutsView,
  type Performer,
  type Picture,
  PICTURE_PROBLEMS,
  PICTURE_TYPES,
  type PictureFile,
  type Placement,
  type Places,
  QUERY_FLAGS,
  type Receipt,
  REFUND_REASONS,
  REFUND_STATUSES,
  type RetriedRefunds,
  type RoomFigures,
  type SalesDay,
  type SalesReport,
  SECTION_KINDS,
  type SectionSales,
  SHELF_MISS,
  SHELF_NAME,
  type ShelfMiss,
  type ShelfPlace,
  SHOW_LISTS,
  type ShowDates,
  type ShowList,
  type ShowNames,
  type ShownVideo,
  type ShowRow,
  type ShowSales,
  type Sponsor,
  type Stage,
  STAGE_SHAPES,
  type TicketBatch,
  type TillView,
  type VenueDetails,
  type VenueList,
  type Video,
  VIDEO_PROBLEMS,
  VIDEO_TYPES,
  type VideoFile,
  VISIBLE_CHECKOUT_STATUS,
  WEBHOOK_MESSAGE_TYPES,
  type WebhookMessage,
} from '@kataar/shared';
import {
  AddDatesDto,
  ChangeBatchesDto,
  ChangedBatchDto,
  ChangeDescriptionDto,
  ChangeEndDto,
  ChangeEventDto,
  ChangeExploreDto,
  ChangeOpeningDto,
  ChangePosterDto,
  ChangeRulesDto,
  ChangeTypeDto,
  ChangeVideoDto,
  PublishEventDto,
  WhichDatesDto,
} from '@/modules/catalog/dto/change-event.dto.js';
import { ChangeMapDto, type PlacedSectionDto } from '@/modules/catalog/dto/change-map.dto.js';
import {
  ChangePlaceDto,
  type CoordinatesDto,
  type GateDto,
} from '@/modules/catalog/dto/change-place.dto.js';
import {
  type BatchDto,
  CreateEventDto,
  type EventDateDto,
  type SectionLimitDto,
  type TicketTypeDto,
} from '@/modules/catalog/dto/create-event.dto.js';
import {
  CreateVenueDto,
  type PlacementDto,
  type RowDto,
  type SectionDto,
  type StageDto,
} from '@/modules/catalog/dto/create-venue.dto.js';
import {
  PeopleDto,
  type PerformerDto,
  type SponsorDto,
} from '@/modules/catalog/dto/event-people.dto.js';
import { StartCheckoutDto } from '@/modules/checkout/dto/start-checkout.dto.js';
import { AskGreetingDto, ChangeGreetingDto } from '@/modules/greetings/dto/greeting.dto.js';
import type { EventInventoryController } from '@/modules/inventory/controllers/event-inventory.controller.js';
import type { HoldsController } from '@/modules/inventory/controllers/holds.controller.js';
import { ConfirmHoldDto } from '@/modules/inventory/dto/confirm-hold.dto.js';
import {
  type GeneralAdmissionLineDto,
  PlaceHoldDto,
} from '@/modules/inventory/dto/place-hold.dto.js';
import { NewPictureDto } from '@/modules/media/dto/new-picture.dto.js';
import { NewVideoDto } from '@/modules/media/dto/new-video.dto.js';
import { OrdersQueryDto, ShowsQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { ReportQueryDto, TillQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import {
  about,
  anything,
  atLeast,
  between,
  byKey,
  day,
  decimal,
  decimalBetween,
  id,
  list,
  long,
  moment,
  money,
  name,
  object,
  oneOf,
  optional,
  orNull,
  type Schema,
  short,
  text,
  time,
  whole,
  yesNo,
} from '@/openapi/schema.js';
import { visit, visitFields } from '@/openapi/visit.js';

type Answer<C, K extends keyof C> = C[K] extends (...args: never[]) => infer R ? Awaited<R> : never;

const currency = about(text, 'ISO 4217, such as INR.');
const timezone = about(text, 'IANA, such as Asia/Kolkata.');
const nextCursor = about(
  orNull(id),
  'Send it back as `cursor` for the next page. Null on the last one.',
);
const page = { limit: optional(between(1, 100)), cursor: optional(id) };
const provider = oneOf(PAYMENT_PROVIDER_NAMES);
const category = oneOf(EVENT_CATEGORIES);
const type = name('EventType', about(oneOf(EVENT_TYPES), 'More are added over time.'));
const suggestedType = about(
  short(MAX_SUGGESTED_TYPE),
  'What you call it when no `type` fits. Buyers do not see it, and Kataar makes new types from it.',
);
const kind = oneOf(SECTION_KINDS);
const standing = list(object<GeneralAdmissionLineDto>({ sectionId: id, quantity: atLeast(1) }), {
  maxItems: 20,
});
const show = object<{ id: string; name: string; startsAt: Date; timezone: string }>({
  id,
  name: text,
  startsAt: time,
  timezone,
});

// Requests

export const eventsQuery = {
  dto: ShowsQueryDto,
  schema: object<ShowsQueryDto>({
    ...page,
    when: optional(oneOf(SHOW_LISTS)),
    group: optional(
      about(
        oneOf(EVENT_GROUPINGS),
        'One row for all dates of a series that are on this list. Left out: one for each date.',
      ),
    ),
  }),
};
export const ordersQuery = {
  dto: OrdersQueryDto,
  schema: object<OrdersQueryDto>({
    ...page,
    from: optional(
      about(
        moment,
        'Placed at this moment or later, with its offset, such as 2027-01-10T00:00:00+05:30.',
      ),
    ),
    to: optional(about(moment, 'Placed before this moment.')),
    eventId: optional(id),
    status: optional(oneOf(ORDER_STATUSES)),
    refundRefused: optional(
      about(
        oneOf(QUERY_FLAGS),
        'Only orders whose money the payment provider would not send back.',
      ),
    ),
    q: optional(
      about(long(2, 254), "Part of the buyer's email address, or the order's reference."),
    ),
  }),
};
export const reportQuery = {
  dto: ReportQueryDto,
  schema: object<ReportQueryDto>({
    from: about(day, 'A day in India, included.'),
    to: about(day, 'A day in India, included. At most a year after `from`.'),
    eventId: optional(id),
  }),
};

export const tillQuery = {
  dto: TillQueryDto,
  schema: object<TillQueryDto>({
    day: optional(about(day, 'In India. Left out: today.')),
    eventId: optional(id),
  }),
};

const onMap = decimalBetween(-MAP_EDGE, MAP_EDGE);
const size = decimalBetween(1, MAP_EDGE);
const placementRequest = object<PlacementDto>({
  x: onMap,
  y: onMap,
  rotation: decimalBetween(-360, 360),
  curveRadius: optional(size),
  width: optional(size),
  depth: optional(size),
});
const stageRequest = object<StageDto>({
  label: short(MAX_STAGE_LABEL),
  shape: oneOf(STAGE_SHAPES),
  x: onMap,
  y: onMap,
  width: size,
  depth: size,
});
const latitude = about(decimalBetween(-90, 90), 'Google Maps copies it first.');
const point = { latitude, longitude: decimalBetween(-180, 180) };
const pointRequest = object<CoordinatesDto>(point);
export const newVenue = {
  dto: CreateVenueDto,
  schema: name(
    'NewVenue',
    object<CreateVenueDto>({
      name: short(MAX_VENUE_NAME),
      city: optional(short(MAX_CITY)),
      address: optional(
        about(short(MAX_ADDRESS), 'Buyers see it, and Google can show your event with it.'),
      ),
      coordinates: optional(pointRequest),
      timezone,
      sections: list(
        object<SectionDto>({
          name: short(MAX_SECTION_NAME),
          kind,
          rows: optional(
            about(
              list(object<RowDto>({ label: short(8), seats: whole }), { maxItems: 500 }),
              'For a reserved section, front row first.',
            ),
          ),
          capacity: optional(about(whole, 'For a standing section.')),
          placement: optional(placementRequest),
        }),
        { maxItems: MAX_SECTIONS },
      ),
      stage: optional(stageRequest),
    }),
  ),
};
export const changedMap = {
  dto: ChangeMapDto,
  schema: name(
    'ChangedMap',
    object<ChangeMapDto>({
      sections: list(object<PlacedSectionDto>({ id, placement: placementRequest }), {
        maxItems: MAX_SECTIONS,
      }),
      stage: optional(stageRequest),
    }),
  ),
};
export const changedPlace = {
  dto: ChangePlaceDto,
  schema: name(
    'ChangedPlace',
    object<ChangePlaceDto>({
      address: orNull(short(MAX_ADDRESS)),
      coordinates: orNull(pointRequest),
      gates: list(
        object<GateDto>({
          name: about(short(MAX_GATE_NAME), 'As it is written at the venue, such as "Gate 4".'),
          coordinates: orNull(pointRequest),
          note: orNull(about(short(MAX_GATE_NOTE), 'What helps to find it, such as "Metro side".')),
          sectionIds: about(
            list(id, { maxItems: MAX_SECTIONS }),
            'Whose tickets say to enter here. A section has one gate at most.',
          ),
        }),
        { maxItems: MAX_GATES },
      ),
    }),
  ),
};
const version = about(
  short(64),
  'The `version` you read. When the event has changed since, the answer is 409. Left out: whatever is there now.',
);
const eventDate = object<EventDateDto>({
  startsAt: moment,
  endsAt: optional(
    about(
      orNull(moment),
      'This and the two below, left out: as far from the start as on the first date. Null: none.',
    ),
  ),
  doorsAt: optional(orNull(moment)),
  salesEndAt: optional(orNull(moment)),
});
const personFields = {
  id: optional(
    about(
      id,
      'Of an entry that the event has already, so that it stays the same one under another name.',
    ),
  ),
  name: short(MAX_PERFORMER_NAME),
  role: optional(orNull(about(short(MAX_PERFORMER_ROLE), 'In your own words, such as "Tabla".'))),
  pictureId: optional(
    about(orNull(id), 'A picture that is `ready`. Null: none. Left out: as it is.'),
  ),
};
const performersRequest = about(
  list(object<PerformerDto>(personFields), { maxItems: MAX_PERFORMERS }),
  'Who is on stage, in the order of the bill. Buyers find the event by these names. You need their permission to use name and picture.',
);
const sponsorsRequest = about(
  list(
    object<SponsorDto>({
      ...personFields,
      link: optional(orNull(about(short(MAX_WEB_ADDRESS), 'Their page, with https://.'))),
    }),
    { maxItems: MAX_SPONSORS },
  ),
  'Who pays for it. They stand at the end of the page.',
);
const batchFields = {
  name: about(short(MAX_TICKET_NAME), 'Buyers see it, such as Early bird.'),
  priceMinor: about(
    money,
    'Never lower than that of the batch before it. Of the last one: the `priceMinor` of its ticket type.',
  ),
  opensAt: optional(
    about(
      orNull(moment),
      'Null or left out: as soon as the one before is over. If that is still on sale at this time, it opens after it.',
    ),
  ),
  endsAt: optional(
    about(
      orNull(moment),
      'Every batch but the last has an end, a `quantity` or both. The last one sells the rest.',
    ),
  ),
  quantity: optional(
    about(
      orNull(between(1, MAX_VENUE_CAPACITY)),
      'How many tickets there are at this price. All batches together: fewer than the type has places.',
    ),
  ),
};
const batches = about(
  list(object<BatchDto>(batchFields), { maxItems: MAX_BATCHES }),
  'Tickets that go on sale one batch after the other. Left out: all at one price.',
);
const changedBatches = about(
  list(
    object<ChangedBatchDto>({
      ...batchFields,
      endsNow: optional(
        about(
          yesNo,
          'Ends a batch that is on sale at this moment, whatever `endsAt` says. Whoever is paying keeps its price.',
        ),
      ),
    }),
    { maxItems: MAX_BATCHES },
  ),
  'All batches of the ticket, in the order they sell. What of each can change is its `mayChange` in the figures of the event.',
);
const eventFields = {
  venueId: id,
  name: short(MAX_EVENT_NAME),
  posterId: optional(
    about(
      orNull(id),
      'A picture that is `ready`. Null: we draw a poster. Left out of a change: it stays.',
    ),
  ),
  videoId: optional(
    about(orNull(id), 'A video that is `ready`. Null: none. Left out of a change: it stays.'),
  ),
  videoWords: optional(
    about(orNull(short(MAX_VIDEO_WORDS)), 'What is said in the video, for whoever cannot hear it.'),
  ),
  description: optional(short(MAX_EVENT_DESCRIPTION)),
  type: optional(about(type, 'Decides the category, and where buyers find the event.')),
  suggestedType: optional(suggestedType),
  category: optional(about(category, 'Only for an event with neither `type` nor `suggestedType`.')),
  minAge: optional(about(between(MIN_AGE, MAX_AGE), 'Left out: all ages.')),
  allAges: optional(
    about(
      yesNo,
      'Somebody has said that everybody may come. Buyers read the same without it, and your own page goes on asking.',
    ),
  ),
  languages: optional(
    about(list(oneOf(LANGUAGES), { maxItems: MAX_LANGUAGES }), 'What is spoken or sung.'),
  ),
  terms: optional(
    about(short(MAX_TERMS), 'House rules in your own words. Buyers see them before they pay.'),
  ),
  performers: optional(performersRequest),
  sponsors: optional(sponsorsRequest),
  ...visitFields,
  startsAt: about(moment, 'With its offset, such as 2027-01-10T19:30:00+05:30.'),
  endsAt: optional(
    about(
      moment,
      'On another day for several days on one ticket. The money leaves two days later. Left out: two days after the start.',
    ),
  ),
  endIsGuess: optional(
    about(
      yesNo,
      'Your software filled `endsAt` in, and nobody has looked at it yet. Your own page then asks whether it is right. For an end within six hours of the start.',
    ),
  ),
  doorsAt: optional(about(moment, 'When people may come in, at most a day before the start.')),
  holdTtlSeconds: optional(about(whole, 'How long a buyer has to pay.')),
  maxTicketsPerHold: optional(whole),
  maxTicketsPerPerson: optional(
    about(
      whole,
      'For all orders of one signed-in buyer together, at least `maxTicketsPerHold`. Left out: no limit.',
    ),
  ),
  salesOpenAt: optional(
    about(moment, 'When buyers can start to buy online. Left out: when the event is published.'),
  ),
  salesEndAt: optional(
    about(
      moment,
      'Until when buyers can buy online, at most until the end of the event. Left out: until it starts.',
    ),
  ),
  waitingRoom: optional(
    about(yesNo, 'Buyers queue for their turn instead of all choosing seats at once.'),
  ),
  onExplore: optional(
    about(
      yesNo,
      'Left out: yes for a new event, and as it was for one that is changed. False: only people with your link find it.',
    ),
  ),
  ticketTypes: list(
    object<TicketTypeDto>({
      name: short(MAX_TICKET_NAME),
      priceMinor: money,
      currency: about(long(3, 3), 'ISO 4217, such as INR.'),
      sectionIds: list(id, { maxItems: 100 }),
      batches: optional(batches),
    }),
    { maxItems: MAX_TICKET_TYPES },
  ),
  sectionLimits: optional(
    about(
      list(object<SectionLimitDto>({ sectionId: id, places: atLeast(1) }), {
        maxItems: MAX_SECTIONS,
      }),
      'Standing sections that sell fewer places than they have.',
    ),
  ),
  moreDates: optional(
    about(
      list(eventDate, { maxItems: MAX_SERIES_DATES - 1 }),
      'The same event on more dates. Each is an event of its own with its own places and sales, and buyers see one card for all of them.',
    ),
  ),
};
export const newEvent = {
  dto: CreateEventDto,
  schema: name(
    'NewEvent',
    object<CreateEventDto>({
      ...eventFields,
      passFor: optional(
        about(
          id,
          'One date of a series. This event is then a ticket for all of them: it stands beside the dates to choose from, and on no list. Set places aside for it with `sectionLimits`, here and on the dates.',
        ),
      ),
    }),
  ),
};
export const whichDates = {
  dto: WhichDatesDto,
  schema: object<WhichDatesDto>({
    dates: optional(
      about(
        oneOf(DATE_SCOPES),
        'The same for every date of its series that is still to come and that it fits. Left out: this one alone.',
      ),
    ),
  }),
};
export const moreDates = {
  dto: AddDatesDto,
  schema: object<AddDatesDto>({
    dates: list(eventDate, { minItems: 1, maxItems: MAX_SERIES_DATES - 1 }),
  }),
};
export const changedEvent = {
  dto: ChangeEventDto,
  schema: name(
    'ChangedEvent',
    object<ChangeEventDto>({ ...eventFields, version: optional(version) }),
  ),
};
export const publishEvent = {
  dto: PublishEventDto,
  schema: object<PublishEventDto>({ version: optional(version) }),
};
export const newDescription = {
  dto: ChangeDescriptionDto,
  schema: object<ChangeDescriptionDto>({ description: orNull(short(MAX_EVENT_DESCRIPTION)) }),
};
export const newPoster = {
  dto: ChangePosterDto,
  schema: object<ChangePosterDto>({
    pictureId: about(orNull(id), 'Null: we draw a poster again.'),
  }),
};
export const newPeople = {
  dto: PeopleDto,
  schema: object<PeopleDto>({
    performers: performersRequest,
    sponsors: sponsorsRequest,
    version: optional(version),
  }),
};
export const newExplore = {
  dto: ChangeExploreDto,
  schema: object<ChangeExploreDto>({ onExplore: yesNo }),
};
export const newPicture = {
  dto: NewPictureDto,
  schema: name(
    'NewPicture',
    object<NewPictureDto>({
      type: oneOf(PICTURE_TYPES),
      bytes: about(between(1, MAX_PICTURE_BYTES), 'The size of the file, exactly.'),
    }),
  ),
};
export const newVideo = {
  dto: NewVideoDto,
  schema: name(
    'NewVideo',
    object<NewVideoDto>({
      type: oneOf(VIDEO_TYPES),
      bytes: about(between(1, MAX_VIDEO_BYTES), 'The size of the file, exactly.'),
    }),
  ),
};
export const newEventVideo = {
  dto: ChangeVideoDto,
  schema: object<ChangeVideoDto>({
    videoId: about(orNull(id), 'Null takes it off.'),
    words: about(
      orNull(short(MAX_VIDEO_WORDS)),
      'What is said in it. Buyers read it under the video.',
    ),
  }),
};
export const newGreeting = {
  dto: AskGreetingDto,
  schema: object<AskGreetingDto>({
    performerId: about(
      id,
      'One of the `performers` of the event. Buyers read their name beside the video, and whoever leaves the list takes the greeting along.',
    ),
  }),
};
export const changedGreeting = {
  dto: ChangeGreetingDto,
  schema: object<ChangeGreetingDto>({
    shown: about(yesNo, 'Whether buyers see it.'),
    onAllDates: about(
      yesNo,
      'On every date of the series, and not only on the one it was asked for.',
    ),
    words: about(
      orNull(short(MAX_VIDEO_WORDS)),
      'What is said in it. Buyers read it under the video.',
    ),
  }),
};
export const newType = {
  dto: ChangeTypeDto,
  schema: object<ChangeTypeDto>({ type: optional(type), suggestedType: optional(suggestedType) }),
};
export const newRules = {
  dto: ChangeRulesDto,
  schema: object<ChangeRulesDto>({
    minAge: about(orNull(between(MIN_AGE, MAX_AGE)), 'Null: all ages.'),
    allAges: optional(
      about(yesNo, 'Somebody has said that everybody may come. Left out, with no age: as it was.'),
    ),
    languages: list(oneOf(LANGUAGES), { maxItems: MAX_LANGUAGES }),
    terms: orNull(short(MAX_TERMS)),
  }),
};
export const newEnd = { dto: ChangeEndDto, schema: object<ChangeEndDto>({ endsAt: moment }) };
export const newOpening = {
  dto: ChangeOpeningDto,
  schema: object<ChangeOpeningDto>({
    salesOpenAt: about(orNull(moment), 'Null: at once.'),
    waitingRoom: yesNo,
  }),
};
export const newBatches = {
  dto: ChangeBatchesDto,
  schema: object<ChangeBatchesDto>({
    ticketType: about(
      short(MAX_TICKET_NAME),
      'The name of the ticket. It has to have batches already.',
    ),
    batches: changedBatches,
    version: optional(version),
  }),
};
export const newHold = {
  dto: PlaceHoldDto,
  schema: name(
    'NewHold',
    object<PlaceHoldDto>({
      seatIds: optional(list(id, { maxItems: 50 })),
      generalAdmission: optional(standing),
      expectedTotalMinor: optional(
        about(
          atLeast(0),
          'What these tickets cost together when your buyer chose them: at your own prices, without the booking fee, like `totalMinor` of a hold. When they cost more by now, nothing is held, and the answer is 409 `hold.price_changed` with the new total. Left out: they are held at what they cost.',
        ),
      ),
      fromExplore: optional(
        about(yesNo, 'Only for buyers, and only counted: they had been on Explore.'),
      ),
    }),
  ),
};
const paidBy = oneOf(PAID_BY_OPTIONS);
export const soldAtTheDoor = {
  dto: ConfirmHoldDto,
  schema: name(
    'BoxOfficeSale',
    object<ConfirmHoldDto>({
      paidBy: optional(
        orNull(about(paidBy, 'How you took the money. `free` makes the order cost nothing.')),
      ),
      buyerName: optional(orNull(long(0, MAX_BUYER_NAME))),
      buyerEmail: optional(
        orNull(
          about(
            long(3, 254),
            'Kataar sends the ticket there, and tells them when the event is moved or cancelled.',
          ),
        ),
      ),
    }),
  ),
};
export const newCheckout = {
  dto: StartCheckoutDto,
  schema: object<StartCheckoutDto>({ provider }),
};

// Answers

const picture = name(
  'Picture',
  object<Picture>({
    id,
    width: whole,
    height: whole,
    sizes: about(
      list(object<Picture['sizes'][number]>({ width: whole, url: text })),
      'WebP, the smallest first, and none wider than the picture you sent.',
    ),
    shareUrl: about(text, 'JPEG of 1200 by 630, for the preview of a shared link.'),
  }),
);
const poster = about(orNull(picture), 'Null: we draw one.');
const performer = {
  id: about(id, 'Stays when you send it back with the list.'),
  name: text,
  role: orNull(text),
  picture: poster,
};
const people = {
  performers: list(object<Performer>(performer)),
  sponsors: list(object<Sponsor>({ ...performer, link: orNull(text) })),
};
const pictureFields = {
  id,
  status: oneOf([
    MEDIA_FILE_STATUS.WAITING,
    MEDIA_FILE_STATUS.CHECKING,
    MEDIA_FILE_STATUS.READY,
    MEDIA_FILE_STATUS.REFUSED,
  ]),
  problem: about(
    orNull(oneOf(PICTURE_PROBLEMS)),
    'Why it was refused. After `failed` the same file may work.',
  ),
  picture: about(orNull(picture), 'Once it is `ready`.'),
} as const;
export const pictureFile = name('PictureFile', object<PictureFile>(pictureFields));
export const pictureToSend = name(
  'PictureToSend',
  object<NewPicture>({
    ...pictureFields,
    upload: about(
      object<NewPicture['upload']>({ url: text, headers: byKey(text), expiresAt: time }),
      'Good for this one file, until `expiresAt`.',
    ),
  }),
);

const videoFields = {
  id,
  width: whole,
  height: whole,
  seconds: whole,
  url: about(text, 'MP4 with H.264 and AAC, at most 1280 by 720 or the other way up.'),
  stillUrl: about(text, 'WebP of the same size, to show until somebody presses play.'),
} as const;
const shownVideo = name(
  'ShownVideo',
  object<ShownVideo>({
    ...videoFields,
    words: about(orNull(text), 'What is said in it. Null: nobody wrote it down.'),
  }),
);
const fileFields = {
  id,
  status: oneOf([
    MEDIA_FILE_STATUS.WAITING,
    MEDIA_FILE_STATUS.CHECKING,
    MEDIA_FILE_STATUS.READY,
    MEDIA_FILE_STATUS.REFUSED,
  ]),
  problem: about(
    orNull(oneOf(VIDEO_PROBLEMS)),
    `Why it was refused: at most ${MAX_VIDEO_SECONDS} seconds, and no more pictures than a minute of 4K has at 30 a second. After \`failed\` the same file may work, after \`too_slow\` it will not.`,
  ),
  video: about(orNull(object<Video>(videoFields)), 'Once it is `ready`.'),
} as const;
export const videoFile = name('VideoFile', object<VideoFile>(fileFields));
export const videoToSend = name(
  'VideoToSend',
  object<NewVideo>({
    ...fileFields,
    upload: about(
      object<NewVideo['upload']>({ url: text, headers: byKey(text), expiresAt: time }),
      'Good for this one file, until `expiresAt`.',
    ),
  }),
);

const greetingFields = {
  id,
  performerId: about(id, 'Of the `performers` of the event it was asked for.'),
  performer: text,
  state: about(
    oneOf(GREETING_STATES),
    '`asked`: the link is out. `preparing`: a video came, and we make it ready. `arrived`: look at it. `shown`: buyers see it. `refused`: preparing it took too long, and the link is used up.',
  ),
  linkExpiresAt: about(orNull(time), 'Null once a video came through the link.'),
  video: about(orNull(shownVideo), 'Once it is there.'),
  onAllDates: about(yesNo, 'Every date of the series shows it.'),
  createdAt: time,
} as const;
export const greeting = name('Greeting', object<Greeting>(greetingFields));
export const greetings = object<{ greetings: Greeting[] }>({ greetings: list(greeting) });
export const greetingToSend = name(
  'GreetingToSend',
  object<NewGreeting>({
    ...greetingFields,
    link: about(
      text,
      'Give it to the performer. It takes one video, for seven days, and this is the only answer that has it.',
    ),
  }),
);

const placement = object<Placement>({
  x: decimal,
  y: decimal,
  rotation: decimal,
  curveRadius: optional(decimal),
  width: optional(decimal),
  depth: optional(decimal),
});
const stage = object<Stage>({
  label: text,
  shape: oneOf(STAGE_SHAPES),
  x: decimal,
  y: decimal,
  width: decimal,
  depth: decimal,
});
const coordinates = orNull(object<Coordinates>(point));
export const venue = name(
  'Venue',
  object<VenueDetails>({
    id,
    name: text,
    city: orNull(text),
    address: orNull(text),
    coordinates,
    timezone,
    capacity: whole,
    stage: orNull(stage),
    createdAt: time,
    sections: list(
      object<VenueDetails['sections'][number]>({
        id,
        name: text,
        kind,
        capacity: whole,
        placement: orNull(placement),
        rows: about(
          list(
            object<VenueDetails['sections'][number]['rows'][number]>({ label: text, seats: whole }),
          ),
          'Front row first. None for a standing section.',
        ),
      }),
    ),
    gates: list(
      object<VenueDetails['gates'][number]>({
        id,
        name: text,
        coordinates,
        note: orNull(text),
        sectionIds: list(id),
      }),
    ),
  }),
);
export const venues = object<VenueList>({
  venues: list(
    object<VenueList['venues'][number]>({
      id,
      name: text,
      city: orNull(text),
      address: orNull(text),
      timezone,
      capacity: whole,
      hasMap: about(yesNo, 'Whether buyers see a map, or only a list of sections.'),
      sections: list(
        object<VenueList['venues'][number]['sections'][number]>({
          id,
          name: text,
          kind,
          capacity: whole,
        }),
      ),
    }),
  ),
});

const explore = about(
  object<ExploreStanding>({ state: oneOf(EXPLORE_STATES), reason: orNull(text) }),
  '`waiting`: we have not checked your store yet. `not_yet` and `taken_off` come with our reason.',
);
const stoppedBecause = about(orNull(text), 'Why Kataar has stopped its sales. Null: we have not.');
const cancelledAt = about(
  orNull(time),
  'When it was called off, for good. It is `closed` too. Null: it goes ahead.',
);

export const event = name(
  'Event',
  object<EventSetup>({
    id,
    venueId: id,
    name: text,
    poster,
    video: orNull(shownVideo),
    description: orNull(text),
    category,
    type: orNull(type),
    suggestedType: orNull(text),
    minAge: about(orNull(whole), 'Null: all ages.'),
    allAges: about(yesNo, 'Somebody has said so.'),
    languages: list(oneOf(LANGUAGES)),
    terms: orNull(text),
    ...people,
    ...visit,
    startsAt: time,
    endsAt: orNull(time),
    endIsGuess: about(yesNo, 'The end was filled in, and nobody has said yet that it is right.'),
    doorsAt: orNull(time),
    status: oneOf(EVENT_STATUSES),
    holdTtlSeconds: whole,
    maxTicketsPerHold: whole,
    maxTicketsPerPerson: orNull(whole),
    salesOpenAt: orNull(time),
    salesEndAt: orNull(time),
    waitingRoom: yesNo,
    onExplore: yesNo,
    explore,
    stoppedBecause,
    cancelledAt,
    publishedAt: orNull(time),
    createdAt: time,
    version: about(text, 'Differs after every change.'),
    ticketTypes: list(
      object<EventSetup['ticketTypes'][number]>({
        id,
        name: text,
        priceMinor: money,
        currency,
        sectionIds: list(id),
        batches: about(
          list(
            object<TicketBatch>({
              name: text,
              priceMinor: money,
              opensAt: orNull(time),
              endsAt: orNull(time),
              quantity: orNull(whole),
            }),
          ),
          'In the order they sell. Empty: all at one price.',
        ),
      }),
    ),
    sectionLimits: list(
      object<EventSetup['sectionLimits'][number]>({ sectionId: id, places: whole }),
    ),
    seriesId: about(orNull(id), 'The same for all dates of one event. Null: it has only one.'),
    isPass: about(yesNo, 'One ticket for all dates of its series.'),
  }),
);

export const addedDates = object<AddedDates>({
  seriesId: id,
  added: about(
    list(object<AddedDates['added'][number]>({ id, startsAt: time })),
    'Drafts, by when they start.',
  ),
});

const places: { [K in keyof Places]: Schema<number> } = {
  capacity: whole,
  sold: whole,
  held: whole,
  available: whole,
};
const eventRow = name(
  'EventRow',
  object<ShowRow>({
    ...places,
    id,
    name: text,
    poster,
    startsAt: time,
    endsAt: orNull(time),
    seriesId: about(orNull(id), 'Null: it has only one date.'),
    isPass: about(yesNo, 'One ticket for all dates of its series.'),
    dates: about(
      whole,
      'So many dates this row stands for: the numbers are of all of them, and the rest is of this one.',
    ),
    status: oneOf(EVENT_STATUSES),
    publishedAt: orNull(time),
    salesOpenAt: orNull(time),
    salesEndAt: orNull(time),
    waitingRoom: yesNo,
    stoppedBecause,
    cancelledAt,
    explore,
    venue: object<ShowRow['venue']>({ name: text, timezone }),
    soldLastHour: whole,
    sales: orNull(object<NonNullable<ShowRow['sales']>>({ grossMinor: money, currency })),
  }),
);
export const events = object<ShowList>({ now: time, shows: list(eventRow), nextCursor });
export const eventNames = object<ShowNames>({
  shows: about(
    list(show),
    'At most 500: what is coming first, soonest first, then what is over, latest first.',
  ),
});
export const eventDates = object<ShowDates>({ now: time, shows: list(eventRow) });

const receiptFields: { [K in keyof Receipt]: Schema<Receipt[K]> } = {
  currency,
  salesMinor: money,
  refundedMinor: money,
  feeMinor: money,
  gstMinor: money,
  yoursMinor: money,
};
const receipt = name(
  'Receipt',
  about(object<Receipt>(receiptFields), 'sales - refunded - fee - gst = yours, always.'),
);
export const eventSales = object<ShowSales>({
  now: time,
  ...people,
  show: eventRow,
  doorsAt: orNull(time),
  endIsGuess: yesNo,
  description: orNull(text),
  category,
  type: orNull(type),
  suggestedType: orNull(text),
  minAge: orNull(whole),
  allAges: yesNo,
  languages: list(oneOf(LANGUAGES)),
  terms: orNull(text),
  ...visit,
  holdTtlSeconds: whole,
  maxTicketsPerHold: whole,
  maxTicketsPerPerson: orNull(whole),
  sections: list(
    object<SectionSales>({
      ...places,
      id,
      name: text,
      kind,
      ticketType: text,
      priceMinor: money,
      currency,
    }),
  ),
  batches: about(
    list(
      object<BatchSales>({
        id,
        ticketTypeId: id,
        ticketType: text,
        name: text,
        priceMinor: money,
        currency,
        opensAt: orNull(time),
        endsAt: orNull(time),
        quantity: orNull(whole),
        soldOut: yesNo,
        sold: about(
          whole,
          'Also those that were refunded: nobody else can have them at this price.',
        ),
        held: whole,
        mayChange: about(
          oneOf(BATCH_CHANGES),
          'On an event that is on sale. nothing: it is over, or it is the last one and on sale. quantity_and_end: buyers can have it now or already do, so its name, price and opening stay. times: it has not opened online, but it or one behind it has to stay, because somebody has tickets or that one is over. So its name, price, number and place in the list stay. all: nobody has any.',
        ),
      }),
    ),
    'In the order they sell. None for a ticket with one price.',
  ),
  place: object<ShowSales['place']>({ venueId: id, city: orNull(text), address: orNull(text) }),
  fromExplore: about(whole, 'Of the tickets sold, those whose buyers had been on Explore first.'),
  waiting: about(
    whole,
    'How many people want to hear when places of the sold out event come back, rounded down to a multiple of 5. 0: fewer than 5.',
  ),
  money: orNull(receipt),
});

export const cancellation = object<EventCancellation>({
  cancelledAt,
  people: about(whole, 'With an account, and with tickets that still stand.'),
  passHolders: about(
    whole,
    'With a pass for the whole series. Cancelling one date refunds none of them.',
  ),
  passFirst: about(
    orNull(id),
    'The pass that has to be cancelled first, because this is the last date of its series that is not cancelled.',
  ),
  refunds: about(
    object<EventCancellation['refunds']>({
      total: whole,
      refunded: whole,
      underway: whole,
      refused: about(
        whole,
        'The payment provider would not send it. Try `refunds.retry` for one, or `events.retryRefunds` for all.',
      ),
    }),
    'Paid orders, one each.',
  ),
  outside: about(
    object<EventCancellation['outside']>({
      count: whole,
      totalMinor: money,
      currency: orNull(currency),
      orders: about(
        list(
          object<EventCancellation['outside']['orders'][number]>({
            id,
            reference: text,
            createdAt: time,
            tickets: whole,
            totalMinor: money,
          }),
        ),
        'The first hundred.',
      ),
    }),
    'Paid outside Kataar, so only you can give the money back.',
  ),
});

export const retriedRefunds = object<RetriedRefunds>({
  refunds: about(whole, 'How many were refused, and are tried again.'),
});

type Miss<W extends ShelfMiss['why']> = Extract<ShelfMiss, { why: W }>;
const miss: Schema<ShelfMiss> = {
  json: {
    anyOf: [
      object<Miss<typeof SHELF_MISS.FEW_EVENTS>>({
        why: oneOf([SHELF_MISS.FEW_EVENTS]),
        events: about(whole, 'On sale in this city.'),
      }),
      object<Miss<typeof SHELF_MISS.SOLD_OUT>>({ why: oneOf([SHELF_MISS.SOLD_OUT]) }),
      object<Miss<typeof SHELF_MISS.MISSING>>({
        why: oneOf([SHELF_MISS.MISSING]),
        parts: list(oneOf([LISTING_PART.POSTER, LISTING_PART.ABOUT, LISTING_PART.ADDRESS])),
      }),
      object<Miss<typeof SHELF_MISS.YOURS>>({
        why: oneOf([SHELF_MISS.YOURS]),
        events: list(object<Miss<typeof SHELF_MISS.YOURS>['events'][number]>({ id, name: text })),
      }),
      object<Miss<typeof SHELF_MISS.FULL>>({
        why: oneOf([SHELF_MISS.FULL]),
        events: about(whole, 'Others that start earlier.'),
      }),
      object<Miss<typeof SHELF_MISS.SHORT>>({ why: oneOf([SHELF_MISS.SHORT]) }),
    ].map(({ json }) => json),
    description:
      'Why it is not there. `yours`: two of your events are. `short`: too few would stand there, so there is no such shelf.',
  },
};
export const explorePlace = object<ExploreAnswer>({
  place: about(
    orNull(
      object<ExplorePlace>({
        city: orNull(text),
        top: about(
          orNull(
            object<ShelfPlace>({
              shelf: oneOf([SHELF_NAME.WEEKEND, SHELF_NAME.PICKED, SHELF_NAME.FRESH]),
              miss: orNull(miss),
            }),
          ),
          "At the top of the city's page. Null: it fits no shelf at the moment.",
        ),
      }),
    ),
    'Null while Explore does not show it. `explore` of the event says why.',
  ),
});

export const room = object<RoomFigures>({
  joined: about(whole, 'Someone who joins again, after their turn, counts again.'),
  waiting: about(whole, 'Joined, and not called yet.'),
  letIn: whole,
  choosing: about(whole, 'Let in, and choosing seats at this moment.'),
});
export const fairness = object<FairnessReport>({
  byTickets: about(
    list(object<FairnessReport['byTickets'][number]>({ tickets: whole, buyers: whole })),
    'How many buyers have 1 ticket, 2 tickets, and so on. Without the box office and sales with an API key.',
  ),
  check: about(
    orNull(
      object<CheckFigures>({
        asked: whole,
        through: whole,
        unchecked: about(whole, 'Let in without, because the check did not answer.'),
      }),
    ),
    'People at the browser check, to about one in a hundred. Null when nobody was asked, and 90 days after the last one was.',
  ),
  waits: about(
    orNull(list(object<{ minutes: number; people: number }>({ minutes: whole, people: whole }))),
    'Everyone of the draw who has come in, by whole minutes since sales opened. Null until the first one has, and 90 days after the event.',
  ),
});
export const availability = object<EventAvailability>({
  eventId: id,
  sections: list(
    object<EventAvailability['sections'][number]>({
      sectionId: id,
      kind,
      capacity: whole,
      available: whole,
    }),
  ),
});
type Seats = Answer<EventInventoryController, 'seats'>;
export const seats = object<Seats>({
  seats: list(
    object<Seats['seats'][number]>({
      seatId: id,
      rowLabel: text,
      seatNumber: whole,
      available: yesNo,
    }),
  ),
});

const bookingFee = about(
  money,
  'What the buyer pays Kataar on top of the total when they pay through a checkout, GST included. No part of your sales.',
);
type Hold = Answer<EventInventoryController, 'placeHold'>;
export const hold: Schema<Hold> = name(
  'Hold',
  object<Hold>({
    id,
    eventId: id,
    status: oneOf(HOLD_STATUSES),
    totalMinor: money,
    bookingFeeMinor: bookingFee,
    currency,
    seatIds: list(id),
    generalAdmission: list(
      object<Hold['generalAdmission'][number]>({ sectionId: id, quantity: whole }),
    ),
    expiresAt: time,
  }),
);
type Booking = Answer<HoldsController, 'confirm'>;
export const booking: Schema<Booking> = name(
  'Booking',
  object<Booking>({
    id,
    holdId: id,
    eventId: id,
    totalMinor: money,
    currency,
    paidBy: about(orNull(paidBy), 'Null: you did not say.'),
    createdAt: time,
    seatIds: list(id),
    generalAdmission: list(
      object<Booking['generalAdmission'][number]>({ sectionId: id, quantity: whole }),
    ),
  }),
);

export const checkout = name(
  'Checkout',
  object<CheckoutView>({
    id,
    holdId: id,
    provider,
    status: oneOf([...CHECKOUT_STATUSES, VISIBLE_CHECKOUT_STATUS.EXPIRED]),
    amountMinor: about(
      money,
      "All that the buyer pays: the hold's `totalMinor` and its `bookingFeeMinor`.",
    ),
    currency,
    clientParams: about(
      orNull(byKey(text)),
      "What the payment provider's own checkout needs to open.",
    ),
    bookingId: orNull(id),
    failureReason: orNull(text),
    createdAt: time,
    expiresAt: time,
    refunds: list(
      object<CheckoutView['refunds'][number]>({
        id,
        reason: oneOf(REFUND_REASONS),
        status: oneOf(REFUND_STATUSES),
        amountMinor: money,
      }),
    ),
  }),
);

const orderFields: { [K in keyof OrderRow]: Schema<OrderRow[K]> } = {
  id,
  reference: about(text, 'What people read out to each other.'),
  status: oneOf(ORDER_STATUSES),
  refundRefused: about(
    yesNo,
    'The payment provider would not send the money back, so it is still owed.',
  ),
  createdAt: time,
  event: object<OrderRow['event']>({ id, name: text, startsAt: time, timezone, cancelled: yesNo }),
  buyer: about(
    orNull(object<NonNullable<OrderRow['buyer']>>({ name: text, email: orNull(text) })),
    'Null when nobody asked at the box office.',
  ),
  boxOffice: about(
    orNull(object<NonNullable<OrderRow['boxOffice']>>({ paidBy: orNull(paidBy) })),
    'Set when you sold it yourself, and not the store.',
  ),
  tickets: whole,
  totalMinor: money,
  bookingFeeMinor: bookingFee,
  currency,
  provider: orNull(provider),
};
export const orders = object<OrderList>({
  orders: list(name('OrderRow', object<OrderRow>(orderFields))),
  nextCursor,
});
export const order = name(
  'Order',
  object<OrderView>({
    ...orderFields,
    venue: text,
    checkoutId: orNull(id),
    lines: list(
      object<OrderView['lines'][number]>({
        id,
        section: text,
        seat: orNull(object<{ row: string; number: number }>({ row: text, number: whole })),
        ticketType: text,
        priceMinor: money,
        cancelled: yesNo,
      }),
    ),
    payment: orNull(
      object<NonNullable<OrderView['payment']>>({
        provider,
        providerPaymentId: orNull(text),
        feeMinor: money,
        gstMinor: money,
        yoursMinor: money,
      }),
    ),
    refunds: list(
      object<OrderView['refunds'][number]>({
        id,
        reason: oneOf(REFUND_REASONS),
        status: oneOf(REFUND_STATUSES),
        amountMinor: money,
        currency,
        providerRefundId: orNull(text),
        createdAt: time,
        updatedAt: time,
      }),
    ),
  }),
);

export const balance = object<MoneyView>({
  totals: list(
    object<MoneyView['totals'][number]>({
      ...receiptFields,
      owedToBuyersMinor: money,
      outsideMinor: money,
    }),
  ),
  shows: list(object<MoneyView['shows'][number]>({ ...receiptFields, event: show })),
});
export const till = name(
  'Till',
  object<TillView>({
    day,
    ways: list(
      object<TillView['ways'][number]>({
        paidBy: about(orNull(paidBy), 'Null: nobody said.'),
        currency,
        orders: about(whole, 'Sold that day, whatever has become of them.'),
        tickets: whole,
        soldMinor: money,
        returnedMinor: about(money, 'Given back that day, also for older orders.'),
      }),
    ),
  }),
);
export const salesReport = name(
  'SalesReport',
  object<SalesReport>({
    everSold: yesNo,
    tickets: whole,
    refundedTickets: whole,
    totals: list(object<SalesReport['totals'][number]>({ ...receiptFields, outsideMinor: money })),
    days: list(
      object<SalesDay>({ day, currency, tickets: whole, salesMinor: money, refundedMinor: money }),
    ),
    shows: list(
      object<SalesReport['shows'][number]>({ ...receiptFields, tickets: whole, event: show }),
    ),
  }),
);
export const payouts = name(
  'Payouts',
  object<PayoutsView>({
    now: time,
    account: orNull(
      object<PayoutAccount>({
        status: oneOf(PAYOUT_ACCOUNT_STATUSES),
        holderName: text,
        accountLast4: text,
        changedAt: time,
      }),
    ),
    upcoming: list(
      object<PayoutsView['upcoming'][number]>({
        event: show,
        amountMinor: money,
        payableAt: time,
        stopped: about(yesNo, 'It waits until Kataar has settled a matter with the event.'),
      }),
    ),
    payouts: list(
      object<Payout>({
        id,
        status: oneOf(PAYOUT_STATUSES),
        amountMinor: money,
        currency,
        bankReference: orNull(text),
        createdAt: time,
        paidAt: orNull(time),
        events: list(object<Payout['events'][number]>({ id, name: text, amountMinor: money })),
      }),
    ),
    elsewhere: list(object<PayoutsView['elsewhere'][number]>({ currency, amountMinor: money })),
  }),
);
export const webhookMessage = name(
  'WebhookMessage',
  object<WebhookMessage>({
    id: about(id, 'The same for every try, so it tells a repeat from something new.'),
    type: oneOf(WEBHOOK_MESSAGE_TYPES),
    createdAt: time,
    data: object<WebhookMessage['data']>({
      bookingId: id,
      orderId: id,
      eventId: id,
      ticketCount: whole,
      totalMinor: money,
      currency,
    }),
  }),
);

/** What every refusal looks like. */
export const problem = name(
  'Problem',
  object<{
    statusCode: number;
    code?: string;
    message: string | string[];
    details?: Record<string, unknown>;
  }>({
    statusCode: whole,
    code: optional(
      about(
        text,
        'Stable, to decide by. Only broken business rules have one, such as `hold.sold_out`.',
      ),
    ),
    message: {
      json: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
    },
    details: optional(byKey(anything)),
  }),
);
