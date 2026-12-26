import type {
  BatchChange,
  EventPeople,
  EventType,
  ExploreStanding,
  Json,
  Language,
  Level,
  ListingFacts,
  Picture,
  Placement,
  SECTION_KIND,
  SectionKind,
  Setting,
  ShowDates,
  Stage,
  TicketBatch,
  Video,
  Visit,
  WeatherPlan,
} from '@kataar/shared';
import type { NOTICE_TONE } from '@/common/constants/looks';
import type { NoticeContent } from '@/common/types/components';
import type { SeatMapRow } from '@/common/types/event';
import type { Box, Point } from '@/common/types/helpers';
import type { SectionSales, Show } from '@/common/types/services';
import type { SalesEnd, TimesShape } from '@/modules/shows/constants/form';
import type { NextStep, SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import type { PeopleBody } from '@/modules/shows/helpers/people-form';
import type { TypeChoice } from '@/modules/shows/helpers/type-choice';
import type { Cancellation, Setup, Venue } from '@/modules/shows/types/services';

/** One date of a series with its start, by the clock at the venue: '2027-01-02 06:00'. They sort as text. */
export type Slot = string;

/** Days as 'YYYY-MM-DD' and times as 'HH:MM'. */
export interface DatesForm {
  date: string | null;
  time: string | null;
  /** More start times on each day. Null while one is not chosen. */
  moreTimes: (string | null)[];
  /** 0 for Monday to 6 for Sunday. None: only the first day and what is in `addedDates`. */
  weekdays: number[];
  until: string | null;
  removedDates: Slot[];
  addedDates: Slot[];
}

/** Days and times by the clock at the venue. */
export interface BatchRow {
  /** Stays with the row when others come and go. */
  key: number;
  name: string;
  /** Not of the last one: that is the price of the ticket. */
  price: string;
  /** Empty: no number. */
  quantity: string;
  opensLater: boolean;
  opensDate: string | null;
  opensTime: string | null;
  ends: boolean;
  endsDate: string | null;
  endsTime: string | null;
  /** Only of one that is on sale: it is over as soon as this is saved. */
  endsNow?: boolean;
}

export type Batch = Json<TicketBatch>;

export type ChangedBatch = Batch & { endsNow?: boolean };

export type SavedBatch = Batch & { mayChange: BatchChange };

export interface BatchContext {
  /** In paise, or null while it is not a price. */
  lastPriceMinor: number | null;
  places: number;
  timezone: string;
  /** Between them online sales run. Null while that is not chosen. */
  salesOpen: number | null;
  salesEnd: number | null;
  now: number;
  /** On an event that is on sale, what of each row can still change. Left out: everything of every row. */
  allowedChanges?: BatchChange[];
  /** The batches that buyers can have now, by the key of their row. */
  savedOnSale?: Map<number, BatchOnSale>;
}

export interface BatchOnSale {
  /** Sold or being paid for. */
  taken: number;
  endsAt: number | null;
}

export interface PersonForm {
  key: string;
  /** Not for somebody who was never saved. Sent back, it keeps everything else that belongs to the entry. */
  id?: string;
  name: string;
  role: string;
  link: string;
  picture: Picture | null;
}

export type PeopleKind = keyof EventPeople;

export type PeopleForm = Record<PeopleKind, PersonForm[]>;

export interface GateForm {
  key: number;
  name: string;
  note: string;
  point: string;
}

export interface PlaceForm {
  address: string;
  point: string;
  gates: GateForm[];
  /** The key of the gate of each section. Not in it: any gate. */
  gateBySection: Record<string, number>;
}

export interface SectionForm {
  key: number;
  name: string;
  kind: SectionKind;
  /** Numbers stay as typed until they are sent, so that a half-typed one is not corrected under someone's fingers. */
  places: string;
  rows: string;
  /** One number for every row, or one for each. */
  seats: string;
}

export interface VenueForm {
  name: string;
  city: string;
  address: string;
  sections: SectionForm[];
}

export interface VenueBody {
  name: string;
  city: string;
  address?: string;
  timezone: string;
  sections: (
    | { name: string; kind: typeof SECTION_KIND.GENERAL_ADMISSION; capacity: number }
    | { name: string; kind: typeof SECTION_KIND.RESERVED; rows: { label: string; seats: number }[] }
  )[];
}

export interface DrawnSection {
  id: string;
  name: string;
  capacity: number;
  /** None for a standing section, whose size is part of its placement. */
  rows: SeatMapRow[];
}

/** Never changed in place, so that each step can be taken back. */
export interface MapDrawing {
  stage: Stage | null;
  placements: Record<string, Placement>;
}

export interface SectionFootprint {
  id: string;
  width: number;
  depth: number;
  /** From the edge to where its placement is: the middle of the front row. */
  front: number;
  size: { width?: number; depth?: number };
}

export interface MapShape {
  name: string;
  outline: Point[];
  centre: Point;
  box: Box;
}

export type MapEdge = readonly [Point, Point];

/** Days as 'YYYY-MM-DD' and times as 'HH:MM', by the clock at the venue. What belongs to another shape is kept while this one is chosen. */
export interface TimesForm extends DatesForm {
  shape: TimesShape;
  /** Only of several days on one ticket. */
  lastDay: string | null;
  /** Null: nobody has said, and `getEndTime` guesses. */
  endTime: string | null;
  doorsTime: string | null;
  /** Null: nobody has said, and `getSalesEndChoice` takes the usual. */
  salesEnd: SalesEnd | null;
  salesEndDate: string | null;
  salesEndTime: string | null;
}

export interface DateTimes {
  startsAt: string;
  endsAt?: string;
  doorsAt?: string;
  salesEndAt?: string;
}

export interface VisitForm {
  level: Level | null;
  /** Separated with commas. */
  included: string;
  notIncluded: string;
  bring: string;
  weather: WeatherPlan | null;
  openingHours: string;
  /** Null: as usual for its type. */
  setting: Setting | null;
  forChildren: boolean | null;
}

export interface RulesForm {
  /** As typed. Empty: nobody has said. */
  minAge: string;
  /** Somebody has said that everybody may come. Never together with an age. */
  allAges: boolean;
  languages: Language[];
  terms: string;
}

export interface EventForm extends TimesForm, RulesForm {
  name: string;
  type: TypeChoice;
  /** What its organizer calls it when none of ours fits. Kept while another type is chosen. */
  ownType: string;
  /** Null: we draw one. */
  poster: Picture | null;
  video: Json<Video> | null;
  videoWords: string;
  about: string;
  people: PeopleForm;
  visit: VisitForm;
  venueId: string | null;
  free: boolean;
  /** By section. A section nobody has touched yet is not in it. */
  tickets: Record<string, { name: string; price: string }>;
  /** Of standing sections that sell fewer places than they have, as typed. By section. */
  placeLimits: Record<string, string>;
  /** By the first section of a ticket. One that sells at one price is not in it. */
  batches: Record<string, BatchRow[]>;
  /** In one order. */
  maxTickets: number;
  limitPerPerson: boolean;
  /** In all orders of one account together. Never below `maxTickets`, and kept while there is no limit. */
  maxPerPerson: number;
  holdSeconds: number;
  opensLater: boolean;
  opensDate: string | null;
  opensTime: string | null;
  waitingRoom: boolean;
  onExplore: boolean;
}

export type TypeForm = Pick<EventForm, 'type' | 'ownType'>;

export type OpeningTimeForm = Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime'>;

export type Errors = Record<string, string>;

export type VenueSection = Venue['sections'][number];

export interface TicketRow {
  /** Its capacity is what it sells. */
  section: VenueSection;
  /** All places it has. */
  maxPlaces: number;
  name: string;
  price: string;
}

export interface TicketType {
  name: string;
  priceMinor: number;
  sections: Venue['sections'];
  batches: BatchRow[];
}

export type KindBody = { type: EventType } | { suggestedType: string };

export interface EventBody extends PeopleBody, Partial<Visit> {
  venueId: string;
  name: string;
  posterId: string | null;
  videoId: string | null;
  videoWords: string | null;
  description?: string;
  type?: EventType;
  suggestedType?: string;
  minAge?: number;
  allAges: boolean;
  languages: Language[];
  terms?: string;
  startsAt: string;
  endsAt?: string;
  endIsGuess: boolean;
  doorsAt?: string;
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  maxTicketsPerPerson?: number;
  salesOpenAt?: string;
  salesEndAt?: string;
  waitingRoom: boolean;
  onExplore: boolean;
  ticketTypes: {
    name: string;
    priceMinor: number;
    currency: string;
    sectionIds: string[];
    batches?: Json<TicketBatch>[];
  }[];
  sectionLimits: { sectionId: string; places: number }[];
  moreDates?: DateTimes[];
  passFor?: string;
}

export type BuyerRules = Pick<Setup, 'minAge' | 'allAges' | 'languages' | 'terms'>;

export type Refunds = Cancellation['refunds'];

/** Everybody we can write to who has a ticket for the date, or a pass for its whole series. */
export interface PeopleToNotify {
  people: number;
  passHolders: number;
  /** Orders that were paid at the box office. Not everybody leaves an address there. */
  outside: { count: number };
}

export type EventExploreStanding = Json<ExploreStanding>;

export type SeriesDates = Json<ShowDates>;

export interface Listing {
  facts: ListingFacts;
  /** By the clock at the venue. An end that is only a guess is missing in it. */
  times: TimesForm;
  timezone: string;
  /** Said or guessed. Null: it has none. */
  endsAt: string | null;
  minAge: number | null;
}

export type SaveOutcome =
  | { kind: typeof SAVE_OUTCOME.DRAFT | typeof SAVE_OUTCOME.CHANGED | typeof SAVE_OUTCOME.ON_SALE }
  | { kind: typeof SAVE_OUTCOME.NOT_ON_SALE; error: unknown };

export interface NoticeWithTone extends NoticeContent {
  tone?: typeof NOTICE_TONE.CAREFUL | typeof NOTICE_TONE.FAILED;
}

export interface SaveOutcomeNotice extends NoticeWithTone {
  action?: NextStep;
}

export type EventTimes = Pick<Show, 'startsAt' | 'endsAt' | 'salesEndAt'>;

export interface PriceGroup {
  /** What people call it, with what it costs: no two groups share both. */
  ticketType: string;
  priceMinor: number;
  currency: string;
  capacity: number;
  sold: number;
  held: number;
  available: number;
  sections: SectionSales[];
}
