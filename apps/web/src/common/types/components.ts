import type { CSSProperties, ReactNode, RefObject } from 'react';
import type {
  CheckNeeded,
  HourCycle,
  Json,
  OutingLevel,
  Picture,
  ShownVideo,
} from '@kataar/shared';
import type { Icon } from '@/common/components/icons';
import type {
  BUTTON_SIZE,
  ButtonTone,
  CardShape,
  DropLook,
  EmptyReason,
  EmptySize,
  LoaderBox,
  NoticeTone,
  PosterFace,
} from '@/common/constants/looks';
import type { Mood, Sign } from '@/common/constants/moods';
import type { PlayerState } from '@/common/constants/progress';
import type { ListedEvent } from '@/common/types/event';
import type {
  BatchLine,
  DayRange,
  Limits,
  Option,
  OutingInfo,
  Palette,
  Place,
  ActionMessages,
} from '@/common/types/helpers';
import type { FileUpload, NextPage } from '@/common/types/hooks';
import type { Progress, Show } from '@/common/types/services';
import type { SuggestionGroup } from '@/common/types/suggestion';
import type { Viewer } from '@/common/types/viewer';

export interface ButtonLook {
  tone?: ButtonTone;
  size?: typeof BUTTON_SIZE.SMALL;
}

export interface SwitchProps {
  on: boolean;
  onChange(on: boolean): void;
  describedBy?: string;
  children: ReactNode;
}

export interface Face {
  holes: string;
  /** Left out: a whole ticket. */
  paper?: string;
  /** Degrees. */
  lean?: number;
  piece?: string;
}

export type Mark = Mood | Sign;

export interface DialogProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm(): void;
  /** Also Escape and a press beside it, unless there is `onLeave`. Not called while busy. */
  onCancel(): void;
  /** For a question with two answers that both do something: the way out of it, which does nothing. */
  onLeave?(): void;
}

export interface ConfirmProps<Answer> {
  children: string;
  icon?: ReactNode;
  /** For those who hear the button without seeing its row. */
  label?: string;
  title: string;
  body: ReactNode;
  /** The button that does it. Left out: the same words as here. */
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  raised?: boolean;
  disabled?: boolean;
  onAsk?(): unknown;
  /** The question stays, busy, until this is done, and shows why when it fails. */
  onConfirm(): Promise<Answer>;
  navigate?(): void;
  messages?: ActionMessages<Answer>;
  explain?: (error: unknown) => string;
}

export interface FieldFrameProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export interface DropLabels {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  look?: DropLook;
  icon?: ReactNode;
}

export interface PopupProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  title: string;
  alignEnd?: boolean;
  className?: string;
  children: ReactNode;
}

export interface ControlProps extends Pick<DropLabels, 'look' | 'icon' | 'error' | 'hint'> {
  id: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  valueText: string | null;
  placeholder?: string;
  isActive?: boolean;
}

export interface PickerProps extends DropLabels, Limits {
  placeholder?: string;
}

export interface RangeProps extends PickerProps {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  open?: boolean;
  onOpen?(open: boolean): void;
}

export interface DaysProps extends Limits {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  onDone(): void;
}

export interface CalendarPickerProps extends PickerProps {
  valueText: string | null;
  isActive?: boolean;
  open?: boolean;
  onOpen?(open: boolean): void;
  children(close: () => void): ReactNode;
}

export interface SelectProps extends DropLabels {
  value: string;
  options: Option[];
  onChange(value: string): void;
  /** Left out: when there are more than ten options. */
  searchable?: boolean;
  allowOther?: boolean;
  placeholder?: string;
}

export interface SearchableSelectProps extends DropLabels {
  value: string;
  valueText: string | null;
  isActive?: boolean;
  placeholder?: string;
  /** Null: no box, and typing jumps through the list. */
  searchLabel: string | null;
  emptyText: string;
  startAt?: string;
  findOptions(typed: string): Option[];
  onChange(value: string): void;
}

export interface InlineChoiceProps {
  title: string;
  valueText: string;
  isActive: boolean;
}

export interface InlineSelectProps extends InlineChoiceProps {
  value: string;
  onChange(value: string): void;
  findOptions(typed: string): Option[];
  searchLabel?: string;
  emptyText?: string;
  tiles?: boolean;
}

export interface InlineDaysProps extends InlineChoiceProps, Limits {
  /** The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

export interface OptionsProps {
  label: string;
  value: string;
  options: Option[];
  emptyText?: string;
  tiles?: boolean;
  takesFocus: boolean;
  onChoose(value: string): void;
}

export interface TimePickerProps extends DropLabels {
  /** 'HH:MM', on a 24 hour clock. */
  value: string | null;
  onChange(time: string): void;
  hourCycle?: HourCycle;
}

export interface DaysFilterProps extends Limits {
  label: string;
  icon?: ReactNode;
  /** The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

export type Random = () => number;

export interface Art {
  draw(ink: Palette, random: Random): ReactNode;
  /** Top of the 400 x 134 strip that still reads as this poster when there is only room for a strip. */
  strip: number;
  /** The box is in % of the poster's width, on a 100 x 125 sheet. */
  type: {
    face: PosterFace;
    at: string;
    width: number;
    height: number;
    max: number;
    color(ink: Palette): string;
  };
}

export interface PosterPictureProps {
  picture: Picture;
  fallback?: ReactNode;
  /** The sheet is not shaped like a poster, so no picture fills it. */
  onBand?: boolean;
}

export interface PosterProps {
  seed: string;
  name?: string;
  /** The organizer's own. Nothing is printed on the artwork then. */
  picture?: Picture | null;
  strip?: boolean;
  className?: string;
}

export interface SuggestProps {
  label: string;
  placeholder: string;
  maxLength: number;
  typed: string;
  onType(typed: string): void;
  onClear(): void;
  groups: SuggestionGroup[];
  open: boolean;
  onOpenChange(open: boolean): void;
  onChoose(href: string): void;
}

export interface SeekBarProps {
  /** In seconds, both. */
  position: number;
  durationSeconds: number;
  onSeek(at: number): void;
}

export interface CopyByHandProps {
  value: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onCopied(): void;
  onClose(): void;
}

export interface ShowCardProps {
  slug: string;
  event: ListedEvent;
  /** By the server's clock, from the answer the event came in. */
  now: string;
  storeName?: string;
  shape?: CardShape;
  dateText?: string;
  timeText?: string;
  as?: 'h3' | 'h4';
  canSave?: boolean;
}

export interface EmptyProps {
  title: string;
  reason?: EmptyReason;
  picture?: ReactNode;
  as?: 'h1' | 'h2';
  size?: EmptySize;
  children?: ReactNode;
  action?: ReactNode;
}

export interface LogoProps {
  className?: string;
}

export interface SiteFooterProps {
  isSignedIn: boolean;
  hasSoundSwitch: boolean;
}

export interface StoreFooterProps {
  /** Null on a page that is nobody's store, such as signing in. */
  name: string | null;
  hasSoundSwitch: boolean;
}

export interface MainNavProps {
  storeSlug: string | null;
  isSecret: boolean;
  viewer: Viewer | null;
  isSignedOut: boolean;
}

export interface ShellProps {
  store?: { name: string; slug: string };
  /** Whoever has the address of this page can use it, so no other address may carry it. */
  isSecret?: boolean;
  children: ReactNode;
}

export interface OutingFactsProps {
  event: OutingInfo & { level: OutingLevel | null };
  className?: string;
}

export interface BotCheckProps {
  needed: CheckNeeded;
  onSolved(token: string): void;
  onUnsolved(why: Error): void;
}

export interface SaveEventProps {
  event: { id: string; name: string };
  /** Null: our own sign-in page. */
  storeSlug?: string | null;
  /** While a crowd waits on this page. */
  isQuiet?: boolean;
}

export interface LoaderProps {
  eventId?: string;
  onEntryCode?: boolean;
}

export interface NoticeContent {
  title?: string;
  text: string;
  icon?: Mark;
}

export interface NoticeProps {
  /** `careful`: they should know this first. `failed`: it did not work, and is announced. */
  tone?: NoticeTone;
  /** A face only beside a title, and never for money. */
  icon?: Mark;
  title?: string;
  /** What it means for them, what to do, and by when. `text` is for a `NoticeContent`, handed over whole. */
  children?: ReactNode;
  text?: string;
  action?: ReactNode;
}

export interface LoadingProps {
  /** As it is read out: "your orders". */
  what: string;
  /** The page's most important part. Only this one speaks when it takes long. */
  isMain?: boolean;
  children?: ReactNode;
  /** The loader for one box that waits, in the middle of it. The box is `relative`. `code` is the white square of an entry code. */
  box?: LoaderBox;
}

export interface EventTimesProps {
  event: { startsAt: string; endsAt?: string | null; doorsAt?: string | null };
  timezone: string;
  night?: boolean;
}

export interface TicketEvent {
  id: string;
  name: string;
  startsAt: string;
  endsAt?: string | null;
  doorsAt?: string | null;
  venue: string;
  timezone: string;
}

export interface TicketPaperProps {
  style: CSSProperties;
  hasSheen?: boolean;
  className?: string;
  poster: ReactNode;
  name: ReactNode;
  date: ReactNode;
  venue: ReactNode;
  venueTerm?: string;
  children: ReactNode;
}

export interface BatchListProps {
  label: string;
  lines: (BatchLine & { detail?: string })[];
}

export interface VideoControlsProps {
  state: PlayerState;
  position: number;
  durationSeconds: number;
  isRunning: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
  onTogglePlay(): void;
  onSeek(position: number): void;
  onToggleMuted(): void;
  onToggleFullscreen(): void;
}

export interface VideoPlayerProps {
  video: Json<Omit<ShownVideo, 'words'>>;
  transcript: string | null;
  /** To stand after "Play": "the video of Opening Night". */
  name: string;
}

export interface MapsLinkProps {
  place: Place;
  placeLabel: string;
}

export interface Tab {
  name: string;
  href: string;
  current: boolean;
  icon?: Icon;
}

export type ShowCounts = Pick<Show, 'capacity' | 'sold' | 'held' | 'available'>;

export interface ShowHeroProps {
  show: Show;
  heading: ReactNode;
  headline?: ReactNode;
  selling?: boolean;
}

export interface NoAccessProps {
  to?: string;
  cannot?: string;
  who?: string;
}

export interface ReceiptLine {
  key: string;
  name: ReactNode;
  /** Left out while it is on its way. */
  amountMinor?: number;
  explanation?: string;
}

export interface ReceiptProps {
  title: string;
  lines: ReceiptLine[];
  total: ReceiptLine;
  currency: string;
  children?: ReactNode;
}

export interface LongListProps {
  list: { pages: unknown[]; next: NextPage };
  /** How many there are and what they are called, read out when more have come: "60 orders shown". */
  shown: number;
  what: string;
  children: ReactNode;
}

export interface MissingProps {
  what: string;
  as?: 'h1' | 'h2';
  href: string;
  children: string;
}

export interface FileFieldProps {
  label: string;
  chooseLabel: string;
  types: readonly string[];
  hint: ReactNode;
  upload: FileUpload;
  progressText: Record<Progress['step'], string>;
  children?: ReactNode;
  aside?: ReactNode;
}

export interface CheckChipsProps<Value extends string> {
  legend: ReactNode;
  hint?: string;
  options: readonly Value[];
  chosen: readonly Value[];
  max?: number;
  name(value: Value): string;
  note?(value: Value): string | undefined;
  onChange(chosen: Value[]): void;
}

export interface RadioProps<Value extends string> extends Pick<
  CheckChipsProps<Value>,
  'legend' | 'hint' | 'options' | 'name'
> {
  ref?: RefObject<HTMLFieldSetElement | null>;
  /** Null: none yet. */
  value: Value | null;
  disabled?: boolean;
  onChange(value: Value): void;
}

export interface OptionCardsProps<Value extends string | boolean> {
  options: readonly { value: Value; name: string; means?: string }[];
  /** Null: none yet. */
  value: Value | null;
  /** For the columns. */
  className?: string;
  onChange(value: Value): void;
}

export interface ZoomButtonsProps {
  /** How much closer one press goes. */
  factor: number;
  canZoomOut: boolean;
  className?: string;
  onZoom(factor: number): void;
  children?: ReactNode;
}
