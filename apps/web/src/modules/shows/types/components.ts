import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type {
  BatchChange,
  EventCategory,
  EventKind,
  EventPeople,
  EventType,
  ExplorePlace,
  ExploreStanding,
  HourCycle,
  Json,
  LISTING_POINT,
  ListingPoint,
  Picture,
  Preferences,
  RoomFigures,
  ShownVideo,
  TicketBatch,
  Video,
  Visit,
} from '@kataar/shared';
import type { ListedEvent } from '@/common/types/event';
import type { Camera, Point, Says } from '@/common/types/helpers';
import type { FileUpload } from '@/common/types/hooks';
import type { Sales, Show } from '@/common/types/services';
import type { BatchMoment, MAP_GESTURE } from '@/modules/shows/constants/form';
import type { Step } from '@/modules/shows/helpers/event-form';
import type { PictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import type { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import type { askGreeting, changeGreeting } from '@/modules/shows/services/videos-api';
import type {
  BatchRow,
  ChangedBatch,
  Concerned,
  Dates,
  DatesForm,
  DateTimes,
  DrawnSection,
  Errors,
  EventForm,
  GateForm,
  KindBody,
  Listing,
  MapDrawing,
  PeopleForm,
  PeopleKind,
  PersonForm,
  PlaceForm,
  Rules,
  RulesForm,
  SectionForm,
  TimesForm,
  TypeForm,
  VenueForm,
  VisitForm,
} from '@/modules/shows/types/helpers';
import type {
  GreetingRow,
  NewDate,
  Setup,
  Venue,
  VenueWithMap,
  VideoChange,
  WhichDates,
} from '@/modules/shows/types/services';
import type { StepProps } from '@/modules/shows/types/shows';

export interface AboutFieldProps {
  value: string;
  error?: string | null;
  onChange(words: string): void;
  onBlur?(): void;
}

export interface AboutPanelProps {
  /** The event's name. */
  name: string;
  text: string | null;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(words: string): Promise<unknown>;
}

export interface BatchFieldsProps {
  label: string;
  rows: BatchRow[];
  /** The price of the ticket, as typed, which is that of the last batch. */
  lastPrice: string;
  /** By row and field, as in "2.price". */
  errors: Record<string, string>;
  leaveField(field: string): void;
  onChange(edit: (rows: BatchRow[]) => BatchRow[]): void;
  /** The event's own day, the last one possible. */
  latest: string | null;
  hourCycle: HourCycle;
  /** On an event that is on sale, what of each row can still change. Left out: all of all. Rows come and go only behind those that stay. */
  changes?: BatchChange[];
}

export interface RowProps extends Pick<BatchFieldsProps, 'lastPrice' | 'latest' | 'hourCycle'> {
  row: BatchRow;
  /** Undefined for the first one. */
  before: BatchRow | undefined;
  isLast: boolean;
  /** Of one that somebody has tickets of, the name and the price are read, not typed. */
  mayChange: BatchChange;
  /** Of all rows. */
  errors: Record<string, string>;
  onChange(part: Partial<BatchRow>): void;
  leaveField(field: string): void;
  /** Left out for one that has to stay. */
  onRemove?(): void;
}

export interface MomentProps extends Pick<
  RowProps,
  'row' | 'latest' | 'hourCycle' | 'onChange' | 'leaveField'
> {
  day: string;
  time: string;
  of: BatchMoment;
  error(field: string): string | undefined;
}

export type BatchSales = Sales['batches'][number];

export type Batch = Json<TicketBatch>;

export interface BatchesPanelProps {
  sales: Sales;
  mayChange: boolean;
  hourCycle: HourCycle;
  /** `seen`: as they were when the form was opened. */
  onSave(ticketType: string, seen: Batch[], batches: ChangedBatch[]): Promise<unknown>;
}

export interface TypedBatches {
  rows: BatchRow[];
  lastPrice: string;
  seen: BatchSales[];
}

export interface SeriesFieldsProps {
  form: DatesForm;
  errors: Errors;
  /** From what the form is by then: Undo comes after more has been typed. */
  change(part: (now: DatesForm) => Partial<DatesForm>): void;
  leaveField(field: string): void;
  hourCycle: HourCycle;
}

export interface WhenFieldsProps extends StepProps {
  form: TimesForm;
  hourCycle: HourCycle;
  /** It is part of a series already: one of its dates, or the pass for all of them. Or it is on sale, and is only moved. */
  inSeries: boolean;
}

export interface DatePanelProps {
  name: string;
  times: Pick<Setup, 'startsAt' | 'endsAt' | 'endIsGuess' | 'doorsAt' | 'salesEndAt'>;
  timezone: string;
  now: number;
  hourCycle: HourCycle;
  keepsBatches: boolean;
  /** Whom a new date concerns, right before they are asked. */
  onAsk(): Promise<Concerned>;
  onMove(to: NewDate): Promise<unknown>;
}

export interface DatesPanelProps {
  /** The date whose page it is. */
  show: Show;
  doorsAt: string | null;
  /** Null for an event with one date, and until they are here. */
  dates: Dates | null;
  now: string;
  mayChange: boolean;
  hourCycle: HourCycle;
  onAdd(dates: DateTimes[]): Promise<unknown>;
  /** Puts every draft among the coming dates on sale. */
  onPublish(draftId: string): Promise<unknown>;
}

export interface ExplorePanelProps {
  /** The event's name. */
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null } & Pick<
    Visit,
    'level' | 'weather'
  >;
  explore: Json<ExploreStanding>;
  /** Null while nobody can find it, and until that is known. */
  place: Json<ExplorePlace> | null;
  /** "Sat 2 Jan", or null once it has begun: some shelves are about certain days. */
  starts: string | null;
  sold: number;
  fromExplore: number;
  mayChange: boolean;
  onSave(onExplore: boolean): Promise<unknown>;
}

/** Where a point is put right: on another page, or by opening its form on this one. */
export type Way = { href: string; newTab?: boolean } | { press(): void };

export interface ListingCheckProps {
  listing: Listing;
  /** As buyers will see it. */
  card: ListedEvent;
  now: string;
  hourCycle: HourCycle;
  /** One below the heading it stands under. */
  as?: 'h2' | 'h3';
  wayTo(point: Exclude<ListingPoint, typeof LISTING_POINT.END>): Way;
  /** Buyers read it already, so an end is said once and then stays. */
  isFinal?: boolean;
  /** By the clock at the venue, or null when our guess is right. */
  onEnd(time: string | null): Promise<unknown>;
  onAllAges(): Promise<unknown>;
  /** Left out where nothing is saved yet. */
  says?: { end: Says; allAges: Says };
}

export type OpeningForm = Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime' | 'waitingRoom'>;

export interface OpeningFieldsProps extends Pick<StepProps, 'errors' | 'change' | 'leaveField'> {
  form: OpeningForm;
  /** The event's own day, the last one possible. */
  latest: string | null;
  hourCycle: HourCycle;
}

export interface OpeningPanelProps {
  /** The event's name. */
  name: string;
  opensAt: string;
  startsAt: string;
  timezone: string;
  waitingRoom: boolean;
  /** How many people the waiting room has, or null while that is not known. */
  joined: number | null;
  now: number;
  mayChange: boolean;
  hourCycle: HourCycle;
  /** Without a time: now. */
  onSave(change: { salesOpenAt: string | null; waitingRoom: boolean }): Promise<unknown>;
}

export interface PosterFieldProps {
  label?: string;
  /** Left out: what a poster has to be like. */
  hint?: string;
  /** What the poster is drawn from without a picture. */
  seed: string;
  /** Left out: nothing is printed on the drawing. */
  name?: string;
  picture: Picture | null;
  upload: FileUpload;
  onTakeAway(): void;
}

export interface PeopleFieldsProps {
  people: PeopleForm;
  /** By the key of an entry. */
  pictures: PictureUploads;
  errors: Errors;
  /** Takes a function, because "Undo" comes back to what was typed meanwhile. */
  onChange(change: (now: PeopleForm) => PeopleForm): void;
  leaveField?(field: string): void;
}

export interface PersonProps extends Pick<PeopleFieldsProps, 'errors' | 'leaveField'> {
  kind: PeopleKind;
  person: PersonForm;
  /** The name, or a number until there is one. */
  called: string;
  place: number;
  isLast: boolean;
  upload: FileUpload;
  onChange(part: Partial<PersonForm>): void;
  onMove(by: -1 | 1): void;
  onRemove(): void;
}

export interface Named {
  name: string;
  role: string | null;
}

export interface PeoplePanelProps {
  /** The event's name. */
  name: string;
  event: Json<EventPeople>;
  mayChange: boolean;
  /** `seen`: the lists as they were when somebody began to change them. The page asks again meanwhile. */
  onSave(people: PeopleForm, seen: Json<EventPeople>): Promise<unknown>;
}

export interface PosterPanelProps {
  event: { id: string; name: string; poster: Picture | null };
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(picture: Picture | null): Promise<unknown>;
}

export interface RoomPanelProps {
  figures: RoomFigures;
  /** Null once sales are open. */
  opensAt: string | null;
  now: number;
}

export interface RulesFieldsProps {
  form: RulesForm;
  errors: Errors;
  change(part: Partial<RulesForm>): void;
  leaveField?(field: string): void;
}

export interface RulesPanelProps {
  /** The event's name. */
  name: string;
  event: Rules;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(rules: RulesForm): Promise<unknown>;
}

export interface SalesSwitchProps {
  show: Show;
  /** Finds out which dates of a series it is for. */
  change: ReturnType<typeof useWhichDates>['ask'];
  onChanged(): Promise<unknown>;
}

export interface TypeFieldsProps {
  form: TypeForm;
  errors: Errors;
  change(part: Partial<TypeForm>): void;
  leaveField(field: string): void;
}

export interface TypePanelProps {
  /** The event's name. */
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null };
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(kind: KindBody): Promise<unknown>;
}

export interface VisitFieldsProps {
  /** What the event is, because each type has questions of its own. */
  event: EventKind;
  form: VisitForm;
  errors: Errors;
  change(part: Partial<VisitForm>): void;
  leaveField?(field: string): void;
}

export interface OptionProps<Value extends string> {
  legend: string;
  hint?: ReactNode;
  options: readonly Value[];
  /** Null: none yet. */
  value: Value | null;
  words: Readonly<Record<Value, { name: string; means: string }>>;
  onChange(value: Value): void;
}

export interface VisitPanelProps {
  /** The event's name. */
  name: string;
  event: EventKind & Visit;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(visit: Partial<Visit>): Promise<unknown>;
}

export type Change = Parameters<typeof changeGreeting>[1];

export interface GreetingsPanelProps {
  greetings: GreetingRow[];
  /** Of the event. Only they can be asked. */
  performers: Sales['performers'];
  inSeries: boolean;
  /** Not once the event is over. */
  mayAsk: boolean;
  /** Not once it is cancelled. Taking one away stays possible. */
  mayChange: boolean;
  preferences: Preferences;
  onAsk(performerId: string): ReturnType<typeof askGreeting>;
  onChange(id: string, change: Change): Promise<unknown>;
  onRemove(id: string): Promise<unknown>;
}

export interface GreetingProps extends Pick<
  GreetingsPanelProps,
  'inSeries' | 'mayChange' | 'preferences'
> {
  greeting: GreetingRow;
  onChange(change: Change): Promise<unknown>;
  onRemove(): Promise<unknown>;
}

export interface VideoFieldProps {
  video: Json<Video> | null;
  words: string;
  upload: FileUpload;
  onChange(change: { video?: Json<Video> | null; videoWords?: string }): void;
}

export interface VideoPanelProps {
  event: { id: string; name: string; video: Json<ShownVideo> | null };
  mayChange: boolean;
  /** Answers for which dates it was saved. */
  onSave(change: VideoChange): Promise<WhichDates>;
  /** For this date only. */
  onPutBack(before: VideoChange): Promise<unknown>;
}

export interface DetailsStepProps extends StepProps {
  form: EventForm;
  /** What the poster is drawn from without a picture. */
  seed: string;
  upload: FileUpload;
  film: FileUpload;
  /** `PeopleFields` */
  people: ReactNode;
  hourCycle: HourCycle;
  /** It is part of a series already. */
  inSeries: boolean;
  isPass: boolean;
}

export interface NewVenueProps {
  form: VenueForm;
  errors: Errors;
  ownCities: (string | null)[];
  busy: boolean;
  error: string | null;
  /** Also from what it is by then: Undo comes after more has been typed. */
  onChange: Dispatch<SetStateAction<VenueForm>>;
  leaveField(field: string): void;
  onSave(): void;
  /** Null while there is no other venue to choose. */
  onCancel: (() => void) | null;
}

export interface SectionProps {
  section: SectionForm;
  number: number;
  errors: Errors;
  leaveField(field: string): void;
  onChange(part: Partial<SectionForm>): void;
  onRemove: (() => void) | null;
}

export interface ReviewStepProps {
  form: EventForm;
  isPass: boolean;
  venue: Venue;
  seed: string;
  /** Said under the poster. */
  note: ReactNode;
  /** What its listing still misses. */
  check: ReactNode;
  onChange(step: Step): void;
}

export interface TicketBatchesProps {
  /** What buyers will call it. */
  ticket: string;
  /** As typed above, for the last batch. */
  lastPrice: string;
  /** Undefined: it sells at one price. */
  rows: BatchRow[] | undefined;
  errors: Record<string, string>;
  leaveField(field: string): void;
  /** Null: at one price again. */
  onChange(edit: (rows: BatchRow[] | undefined) => BatchRow[] | null): void;
  latest: string | null;
  hourCycle: HourCycle;
}

export interface TicketsStepProps extends StepProps {
  form: EventForm;
  /** From what the form is by then: Undo comes after more has been typed. */
  setForm: Dispatch<SetStateAction<EventForm>>;
  venue: Venue;
  hourCycle: HourCycle;
}

export interface VenueStepProps {
  /** Undefined while they load. */
  venues: Venue[] | undefined;
  loadError: string | null;
  onRetry(): unknown;
  chosen: string | null;
  error: string | undefined;
  onChoose(venueId: string): void;
  onAdd(): void;
  /** The form for a new venue. While it is open it stands in place of the list. */
  adding: ReactNode;
}

export interface Editing {
  chosen: string | null;
  onChoose(part: string): void;
  onDrag(drawing: MapDrawing | null): void;
  onChange(drawing: MapDrawing, what: string): void;
}

export interface MapCanvasProps {
  sections: DrawnSection[];
  drawing: MapDrawing;
  /** Without what is being dragged, so that the map stands still under it. */
  settled: MapDrawing;
  /** Null: only to look at. */
  editing: Editing | null;
}

export type Gesture = { from: Point; moved: boolean } & (
  | { kind: typeof MAP_GESTURE.MOVE; part: string; offset: Point }
  | { kind: typeof MAP_GESTURE.TURN; section: DrawnSection; middle: Point }
  | { kind: typeof MAP_GESTURE.LOOK; camera: Camera }
);

export interface MapFieldsProps {
  sections: DrawnSection[];
  drawing: MapDrawing;
  chosen: string;
  onChoose(part: string): void;
  onChange(drawing: MapDrawing, what: string): void;
}

export interface NumberProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onFocus?(): void;
  onChange(value: number): void;
}

export interface PointFieldProps {
  label: string;
  /** Whose point it is: "Gate 4". */
  of: string;
  value: string;
  hint?: string;
  error?: string;
  onChange(typed: string): void;
}

export interface PlacePanelProps {
  venue: VenueWithMap;
  mayChange: boolean;
  onSave(form: PlaceForm): Promise<unknown>;
}

export interface ChangeProps extends Omit<PlacePanelProps, 'mayChange'> {
  ref: React.Ref<HTMLFormElement>;
  form: PlaceForm;
  onChange(form: PlaceForm): void;
  onStop(): void;
}

export interface GateProps {
  gate: GateForm;
  number: number;
  errors: Errors;
  /** How many kilometres from the venue, when that is too far. */
  away: number | undefined;
  form: PlaceForm;
  sections: VenueWithMap['sections'];
  onChange(part: Partial<GateForm>): void;
  onSections(gateOf: PlaceForm['gateOf']): void;
  onRemove(): void;
}
