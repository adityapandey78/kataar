import type { Dispatch, ReactNode, Ref, RefObject, SetStateAction } from 'react';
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
  Placement,
  Preferences,
  RoomFigures,
  ShownVideo,
  Video,
  Visit,
} from '@kataar/shared';
import type { ListedEvent } from '@/common/types/event';
import type { ActionMessages, Camera, View } from '@/common/types/helpers';
import type { FileUpload } from '@/common/types/hooks';
import type { Sales, Show } from '@/common/types/services';
import type { FormMoment } from '@/modules/shows/constants/form';
import type { Step } from '@/modules/shows/constants/wizard-step';
import type { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import type { PictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import type { useSeriesScope } from '@/modules/shows/hooks/use-series-scope';
import type { useShowData } from '@/modules/shows/hooks/use-show-data';
import type { useVenueDraft } from '@/modules/shows/hooks/use-venue-draft';
import type { useWizardForm } from '@/modules/shows/hooks/use-wizard-form';
import type { changeGreeting, createGreetingLink } from '@/modules/shows/services/videos-api';
import type {
  Batch,
  BatchRow,
  BuyerRules,
  ChangedBatch,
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
  PeopleToNotify,
  PersonForm,
  PlaceForm,
  RulesForm,
  SaveOutcome,
  SectionForm,
  SeriesDates,
  TicketRow,
  TimesForm,
  TypeForm,
  VenueForm,
  VisitForm,
} from '@/modules/shows/types/helpers';
import type { EventWizardProps } from '@/modules/shows/types/pages';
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

export interface OpenInlineForm {
  formRef: RefObject<HTMLFormElement | null>;
  closeForm(): void;
}

export interface EditablePanelProps {
  title: string;
  what: string;
  mayChange: boolean;
  openRequestCount?: number;
  renderForm(inlineForm: OpenInlineForm): ReactNode;
  children: ReactNode;
}

export interface ChangeButtonProps {
  ref: Ref<HTMLButtonElement>;
  what: string;
  onClick(): void;
}

export interface SaveOrCancelProps {
  busy: boolean;
  disabled?: boolean;
  describedBy?: string;
  onCancel(): void;
}

export interface InlineFormProps extends SaveOrCancelProps {
  formRef: OpenInlineForm['formRef'];
  className?: string;
  error?: string | null;
  onSave(): void;
  children: ReactNode;
}

export interface SavingFormProps<Answer> extends Omit<
  InlineFormProps,
  'busy' | 'error' | 'onSave' | 'onCancel'
> {
  messages: ActionMessages<Answer>;
  save(): Promise<Answer>;
  closeForm(): void;
}

export interface LeaveDialogProps {
  guard: Pick<ReturnType<typeof useLeaveGuard>, 'isAsking' | 'leave' | 'stay'>;
  body: string;
}

export interface AboutFieldProps {
  value: string;
  error?: string | null;
  onChange(words: string): void;
  onBlur?(): void;
}

export interface AboutPanelProps {
  name: string;
  text: string | null;
  mayChange: boolean;
  openRequestCount?: number;
  onSave(words: string): Promise<unknown>;
}

export interface BatchFieldsProps {
  label: string;
  rows: BatchRow[];
  lastPrice: string;
  /** By row and field, as in "2.price". */
  errors: Record<string, string>;
  leaveField(field: string): void;
  onChange(edit: (rows: BatchRow[]) => BatchRow[]): void;
  latest: string | null;
  hourCycle: HourCycle;
  /** On an event that is on sale, what of each row can still change. Left out: all of all. Rows come and go only behind those that stay. */
  allowedChanges?: BatchChange[];
}

export interface BatchRowProps extends Pick<
  BatchFieldsProps,
  'lastPrice' | 'latest' | 'hourCycle'
> {
  row: BatchRow;
  previousRow: BatchRow | undefined;
  isLast: boolean;
  allowedChange: BatchChange;
  /** Of this row, by field. */
  errors: Errors;
  onChange(part: Partial<BatchRow>): void;
  leaveField(field: string): void;
  onRemove?(): void;
}

export interface DayAndTimeFieldsProps {
  /** The space around and between them. */
  className: string;
  dayLabel: string;
  timeLabel: string;
  moment: FormMoment;
  form: { [Field in `${FormMoment}${'Date' | 'Time'}`]?: string | null };
  errors: Errors;
  /** The last day that can be chosen. */
  latest: string | null;
  hourCycle: HourCycle;
  change(part: { [Field in `${FormMoment}${'Date' | 'Time'}`]?: string }): void;
  leaveField(field: string): void;
}

export interface PriceFieldProps {
  label?: string;
  value: string;
  error?: string;
  onChange(price: string): void;
  onBlur?(): void;
}

export type BatchSales = Sales['batches'][number];

export interface BatchesPanelProps {
  sales: Sales;
  mayChange: boolean;
  hourCycle: HourCycle;
  onSave(ticketType: string, batchesWhenOpened: Batch[], batches: ChangedBatch[]): Promise<unknown>;
}

export interface ChangeBatchesFormProps extends BatchesPanelProps, OpenInlineForm {
  batches: BatchSales[];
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
  onAsk(): Promise<PeopleToNotify>;
  onMove(to: NewDate): Promise<unknown>;
}

export interface DatesPanelProps {
  show: Show;
  doorsAt: string | null;
  /** Null for an event with one date, and until they are here. */
  dates: SeriesDates | null;
  now: string;
  mayChange: boolean;
  hourCycle: HourCycle;
  onAdd(dates: DateTimes[]): Promise<unknown>;
  onPublish(draftId: string): Promise<unknown>;
}

export interface ExplorePanelProps {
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

export type FixTarget = { href: string; newTab?: boolean } | { press(): void };

export interface ListingCheckProps {
  listing: Listing;
  card: ListedEvent;
  now: string;
  hourCycle: HourCycle;
  as?: 'h2' | 'h3';
  getFixTarget(point: Exclude<ListingPoint, typeof LISTING_POINT.END>): FixTarget;
  /** Buyers read it already, so an end is said once and then stays. */
  isFinal?: boolean;
  /** By the clock at the venue, or null when our guess is right. */
  onEnd(time: string | null): Promise<unknown>;
  onAllAges(): Promise<unknown>;
  messages?: { end: ActionMessages; allAges: ActionMessages };
}

export interface MissingPointsProps extends Omit<ListingCheckProps, 'card' | 'now' | 'as'> {
  ref: Ref<HTMLUListElement>;
  missing: ListingPoint[];
  onAnswered(): void;
}

export interface AllAgesButtonProps {
  messages: ActionMessages | undefined;
  onPress(): Promise<unknown>;
  onAnswered(): void;
}

export interface EndTimePointProps extends Pick<
  ListingCheckProps,
  'listing' | 'hourCycle' | 'onEnd'
> {
  messages: ActionMessages | undefined;
  isFinal: boolean;
  onAnswered(): void;
}

export interface EndTimeFormProps extends Pick<
  EndTimePointProps,
  'listing' | 'hourCycle' | 'isFinal'
> {
  formRef: OpenInlineForm['formRef'];
  busy: boolean;
  onSave(time: string): void;
  onCancel(): void;
}

export type OpeningForm = Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime' | 'waitingRoom'>;

export interface OpeningFieldsProps extends Pick<StepProps, 'errors' | 'change' | 'leaveField'> {
  form: OpeningForm;
  latest: string | null;
  hourCycle: HourCycle;
}

export interface OpeningPanelProps {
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
  hint?: string;
  seed: string;
  name?: string;
  picture: Picture | null;
  upload: FileUpload;
  onRemove(): void;
}

export interface PeopleFieldsProps {
  people: PeopleForm;
  pictures: PictureUploads;
  errors: Errors;
  /** From what the form is by then: Undo comes after more has been typed. */
  onChange(change: (current: PeopleForm) => PeopleForm): void;
  leaveField?(field: string): void;
}

export interface PersonFieldsProps extends Pick<PeopleFieldsProps, 'errors' | 'leaveField'> {
  kind: PeopleKind;
  person: PersonForm;
  personLabel: string;
  index: number;
  isLast: boolean;
  upload: FileUpload;
  onChange(part: Partial<PersonForm>): void;
  onMove(by: -1 | 1): void;
  onRemove(): void;
}

export interface NamedPerson {
  name: string;
  role: string | null;
}

export interface PeoplePanelProps {
  name: string;
  event: Json<EventPeople>;
  mayChange: boolean;
  /** The page asks again meanwhile, so it also gets the lists as they were when the form was opened. */
  onSave(people: PeopleForm, eventWhenOpened: Json<EventPeople>): Promise<unknown>;
}

export interface PosterPanelProps {
  event: { id: string; name: string; poster: Picture | null };
  mayChange: boolean;
  openRequestCount?: number;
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
  name: string;
  event: BuyerRules;
  mayChange: boolean;
  openRequestCount?: number;
  onSave(rules: RulesForm): Promise<unknown>;
}

export interface SalesSwitchProps {
  show: Show;
  change: ReturnType<typeof useSeriesScope>['ask'];
  onChanged(): Promise<unknown>;
}

export interface TypeFieldsProps {
  form: TypeForm;
  errors: Errors;
  change(part: Partial<TypeForm>): void;
  leaveField(field: string): void;
}

export interface TypePanelProps {
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null };
  mayChange: boolean;
  openRequestCount?: number;
  onSave(kind: KindBody): Promise<unknown>;
}

export interface VisitFieldsProps {
  event: EventKind;
  form: VisitForm;
  errors: Errors;
  change(part: Partial<VisitForm>): void;
  leaveField?(field: string): void;
}

export interface OptionQuestionProps<Value extends string> {
  legend: string;
  hint?: ReactNode;
  options: readonly Value[];
  value: Value | null;
  texts: Readonly<Record<Value, { name: string; means: string }>>;
  onChange(value: Value): void;
}

export interface VisitPanelProps {
  name: string;
  event: EventKind & Visit;
  mayChange: boolean;
  openRequestCount?: number;
  onSave(visit: Partial<Visit>): Promise<unknown>;
}

type GreetingChange = Parameters<typeof changeGreeting>[1];

export interface GreetingsPanelProps {
  greetings: GreetingRow[];
  performers: Sales['performers'];
  inSeries: boolean;
  mayAsk: boolean;
  /** Not once it is cancelled. Taking one away stays possible. */
  mayChange: boolean;
  preferences: Preferences;
  onAsk(performerId: string): ReturnType<typeof createGreetingLink>;
  onChange(id: string, change: GreetingChange): Promise<unknown>;
  onRemove(id: string): Promise<unknown>;
}

export interface GreetingProps extends Pick<
  GreetingsPanelProps,
  'inSeries' | 'mayChange' | 'preferences'
> {
  greeting: GreetingRow;
  onChange(change: GreetingChange): Promise<unknown>;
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
  onSave(change: VideoChange): Promise<WhichDates>;
  /** For this date only. */
  onPutBack(before: VideoChange): Promise<unknown>;
}

export interface DetailsStepProps extends StepProps {
  form: EventForm;
  seed: string;
  posterUpload: FileUpload;
  videoUpload: FileUpload;
  people: ReactNode;
  hourCycle: HourCycle;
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

export interface SectionFieldsProps {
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
  posterNote: ReactNode;
  listingCheck: ReactNode;
  onStep(step: Step): void;
}

export interface TicketBatchesProps {
  ticketName: string;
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

export interface SectionTicketProps extends TicketsStepProps {
  row: TicketRow;
  hasBatches: boolean;
  onUsePriceForAll?(): void;
}

export interface PlaceLimitProps {
  sectionName: string;
  maxPlaces: number;
  /** Undefined: all places are sold. */
  value: string | undefined;
  error?: string;
  onChange(places: string): void;
  onBlur(): void;
}

export interface StepperProps {
  label: string;
  /** Null: no limit, and nothing to count. */
  value: number | null;
  min: number;
  onChange(value: number): void;
}

export interface VenueStepProps {
  venues: Venue[] | undefined;
  loadError: string | null;
  onRetry(): unknown;
  chosenVenueId: string | null;
  error: string | undefined;
  onChoose(venueId: string): void;
  onAdd(): void;
  newVenueForm: ReactNode;
}

export interface MapEditing {
  chosenPart: string;
  onChoose(part: string): void;
  onDrag(drawing: MapDrawing | null): void;
  onChange(drawing: MapDrawing, what: string): void;
}

export interface MapCanvasProps {
  sections: DrawnSection[];
  drawing: MapDrawing;
  settledDrawing: MapDrawing;
  /** Null: only to look at. */
  editing: MapEditing | null;
}

export interface MapNamesProps extends Pick<MapCanvasProps, 'sections' | 'drawing'> {
  chosenPart: string | null;
  camera: Camera;
  view: View;
}

export interface TurnHandleProps {
  placement: Placement;
  camera: Camera;
  view: View;
  isTurning: boolean;
}

export interface MapFieldsProps {
  sections: DrawnSection[];
  drawing: MapDrawing;
  chosenPart: string;
  onChoose(part: string): void;
  onChange(drawing: MapDrawing, what: string): void;
}

export interface NumberFieldProps {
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
  placeName: string;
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

export interface GateFieldsProps {
  gate: GateForm;
  number: number;
  errors: Errors;
  /** From the venue. Undefined while it is not too far. */
  kilometresAway: number | undefined;
  form: PlaceForm;
  sections: VenueWithMap['sections'];
  onChange(part: Partial<GateForm>): void;
  onSectionsChange(gateBySection: PlaceForm['gateBySection']): void;
  onRemove(): void;
}

export interface WizardStepProps
  extends
    Pick<EventWizardProps, 'note'>,
    Required<Pick<EventWizardProps, 'venuesError' | 'onRetryVenues'>>,
    Omit<StepProps, 'change'> {
  step: Step;
  wizard: ReturnType<typeof useWizardForm>;
  venueDraft: ReturnType<typeof useVenueDraft>;
  seed: string;
  isPass: boolean;
  inSeries: boolean;
  posterNote: ReactNode;
  now: number;
  onStep(step: Step): void;
}

export type VenueChoiceProps = Pick<
  WizardStepProps,
  'wizard' | 'venueDraft' | 'venuesError' | 'onRetryVenues' | 'errors'
>;

export interface WizardButtonsProps {
  step: Step;
  isNew: boolean;
  /** So many coming dates of its series are draftCount, this one included. */
  draftCount: number;
  isUploading: boolean;
  isSaving: boolean;
  isAskingToPublish: boolean;
  onStep(step: Step): void;
  onContinue(): void;
  onSave(): void;
  onPublish(): void;
}

export interface ShowPanelsProps {
  sales: Sales;
  data: ReturnType<typeof useShowData>;
}

export interface ShowDetailPanelsProps extends ShowPanelsProps {
  openRequestCounts: Partial<Record<ListingPoint, number>>;
}

export interface ShowNoticesProps {
  sales: Sales;
  error: string | null;
  onRetry(): unknown;
  saveOutcome: SaveOutcome | null;
}

export interface DraftHeadlineProps {
  sales: Sales;
  draftCount: number;
  onPublished(): Promise<void>;
}
