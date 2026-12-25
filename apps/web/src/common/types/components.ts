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
  DropLook,
  LoaderBox,
  NoticeTone,
  PosterFace,
} from '@/common/constants/looks';
import type { Mood, Sign } from '@/common/constants/moods';
import type { outingLine } from '@/common/helpers/visit-words';
import type {
  BatchLine,
  DayRange,
  Limits,
  Option,
  Palette,
  Place,
  Says,
} from '@/common/types/helpers';
import type { FileUpload, NextPage } from '@/common/types/hooks';
import type { Progress, Show } from '@/common/types/services';
import type { SuggestionGroup } from '@/common/types/suggestion';

export interface Look {
  tone?: ButtonTone;
  size?: typeof BUTTON_SIZE.SMALL;
}

export interface SwitchProps {
  on: boolean;
  onChange(on: boolean): void;
  /** The id of what explains it. */
  describedBy?: string;
  children: ReactNode;
}

export interface Face {
  /** Eyes and mouth. They are holes, so what lies behind the ticket shows through. */
  holes: string;
  /** Left out: a whole ticket. */
  paper?: string;
  /** Degrees. */
  lean?: number;
  /** A piece that has come off and moves by itself. */
  piece?: string;
}

/** What stands on the stub of a message: a face, or a plain sign where a face would be wrong. */
export type Mark = Mood | Sign;

export interface Drag {
  x: number;
  y: number;
  at: number;
  dx: number;
  dy: number;
  moving: boolean;
}

export interface DialogProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** Something is lost: the button that does it is amber. */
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
  /** What it does, in a word or two. */
  children: string;
  /** Stands before the words. */
  icon?: ReactNode;
  /** The same with its object, for those who hear the button without seeing its row. */
  label?: string;
  title: string;
  body: ReactNode;
  /** The button that does it. Left out: the same words as here. */
  confirmLabel?: string;
  /** The way out. */
  keep?: string;
  /** Something is lost by it. */
  danger?: boolean;
  /** For the one main action of a page. */
  raised?: boolean;
  disabled?: boolean;
  /** For what the question says and what may have changed since the page was loaded. */
  onAsk?(): unknown;
  /** The question stays, busy, until this is done, and shows why when it fails. */
  onConfirm(): Promise<Answer>;
  /** Goes to the next page after that. The question stays, busy, until that page is there. */
  leave?(): void;
  /** How it went, for whoever is told by a toast. */
  says?: Says<Answer>;
  explain?: (error: unknown) => string;
}

export interface Around {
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
  /** `pill` is a compact button for a row of filters. */
  look?: DropLook;
  /** Says what a `pill` is about. A field has its label over it. */
  icon?: ReactNode;
}

export interface PopupProps {
  /** The control it opens at. */
  button: RefObject<HTMLButtonElement | null>;
  /** Said at the top of the sheet on a phone, where the control is far away. */
  title: string;
  /** In line with the right edge of its control. */
  atEnd?: boolean;
  className?: string;
  children: ReactNode;
}

export interface ControlProps extends Pick<DropLabels, 'look' | 'icon' | 'error' | 'hint'> {
  id: string;
  button: RefObject<HTMLButtonElement | null>;
  /** What is chosen, in words. */
  shown: string | null;
  placeholder?: string;
  /** Marks a filter that is set. */
  set?: boolean;
}

export interface PickerProps extends DropLabels, Limits {
  placeholder?: string;
}

export interface RangeProps extends PickerProps {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  /** Left out: it opens and closes by itself. */
  open?: boolean;
  onOpen?(open: boolean): void;
}

export interface DaysProps extends Limits {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  onDone(): void;
}

export interface CalendarDropProps extends PickerProps {
  shown: string | null;
  set?: boolean;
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
  /** Offers what was typed when the list does not have it. */
  allowOther?: boolean;
  placeholder?: string;
}

export interface ChoiceProps extends DropLabels {
  value: string;
  shown: string | null;
  set?: boolean;
  placeholder?: string;
  /** What the box above the list asks for. Null: no box, and typing jumps through the list. */
  search: string | null;
  nothing: string;
  /** Where the list starts while it does not have what is chosen. */
  startAt?: string;
  find(typed: string): Option[];
  onChange(value: string): void;
}

export interface WordProps {
  /** The question that it answers, over what opens: "Which city?" */
  title: string;
  /** The word itself. */
  shown: string;
  /** False for "any day": it says that nothing was chosen. */
  set: boolean;
}

export interface WordChoiceProps extends WordProps {
  value: string;
  onChange(value: string): void;
  /** What fits what was typed. Without a `search` it is asked with nothing. */
  find(typed: string): Option[];
  /** What the box above the list asks for. Left out: no box. */
  search?: string;
  nothing?: string;
  /** Two beside each other, for a few that have a drawing each. */
  tiles?: boolean;
}

export interface WordDaysProps extends WordProps, Limits {
  /** The usual days. The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

export interface OptionsProps {
  label: string;
  value: string;
  options: Option[];
  nothing?: string;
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
  /** The usual days. The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

export type Random = () => number;

export interface Art {
  draw(ink: Palette, random: Random): ReactNode;
  /** Top of the 400 x 134 strip that still reads as this poster when there is only room for a strip. */
  strip: number;
  /** Where the event's name is set: the box is in % of the poster's width, on a 100 x 125 sheet. */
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
  /** Printed on the sheet if the picture does not come. */
  instead?: ReactNode;
  /** The sheet is not shaped like a poster, so no picture fills it. */
  onBand?: boolean;
}

export interface PosterProps {
  seed: string;
  /** Leave out for art alone. */
  name?: string;
  /** The organizer's own. It lies on the artwork, and then nothing is printed on that. */
  picture?: Picture | null;
  /** Show only the strip of the poster worth showing in a small or wide space. */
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
  /** The list under the field. Empty groups are left out by whoever makes them. */
  groups: SuggestionGroup[];
  open: boolean;
  onOpenChange(open: boolean): void;
  onChoose(href: string): void;
}

export interface SeekBarProps {
  /** In seconds, both. */
  at: number;
  seconds: number;
  onSeek(at: number): void;
}

export interface CopyByHandProps {
  value: string;
  button: RefObject<HTMLButtonElement | null>;
  onCopied(): void;
  onClose(): void;
}

export interface ShellProps {
  store?: { name: string; slug: string };
  /** Whoever has the address of this page can use it, so no other address may carry it. */
  isSecret?: boolean;
  children: ReactNode;
}

export interface OutingFactsProps {
  event: Parameters<typeof outingLine>[0] & { level: OutingLevel | null };
  className?: string;
}

export interface CheckProps {
  needed: CheckNeeded;
  onSolved(token: string): void;
  onUnsolved(why: Error): void;
}

export interface SaveEventProps {
  event: { id: string; name: string };
  /** Whose sign-in page asks somebody who is signed out. Null: our own. */
  storeSlug?: string | null;
  /** While a crowd waits on this page. */
  quiet?: boolean;
}

export interface LoaderProps {
  /** The event that is waited for: only its own pattern passes, in the grey of a ticket that is not paid for yet. */
  of?: string;
  /** In black, for the white square of an entry code. */
  code?: boolean;
}

/** What a page has to say, when it is found out elsewhere. */
export interface Told {
  title?: string;
  text: string;
  mark?: Mark;
}

export interface NoticeProps {
  /** `careful`: they should know this first. `failed`: it did not work, and is announced. */
  tone?: NoticeTone;
  /** A face only beside a title, and never for money. */
  mark?: Mark;
  /** What happened, in six words. Left out when one sentence says it all. */
  title?: string;
  /** What it means for them, what to do, and by when. `text` is for a `Told`, handed over whole. */
  children?: ReactNode;
  text?: string;
  /** The one way out, when it is not the button beside the notice. */
  action?: ReactNode;
}

export interface LoadingProps {
  /** What is on its way, as it is read out: "your orders". */
  what: string;
  /** The page's most important part. Only this one speaks when it takes long. */
  lead?: boolean;
  /** Where the layout is known: the same layout in quiet bars, each in the exact place of what will stand there. Without it the loader stands in the middle of the page. */
  children?: ReactNode;
  /** The loader for one box that waits, in the middle of it. The box is `relative`. `code` is the white square of an entry code. */
  box?: LoaderBox;
}

export interface WhenLinesProps {
  event: { startsAt: string; endsAt?: string | null; doorsAt?: string | null };
  timezone: string;
  /** Says which night it is, for what starts after midnight. */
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

export interface PaperProps {
  style: CSSProperties;
  sheen?: boolean;
  className?: string;
  band: ReactNode;
  name: ReactNode;
  date: ReactNode;
  venue: ReactNode;
  venueTerm?: string;
  /** What stands on the stub. */
  children: ReactNode;
}

export interface BatchListProps {
  label: string;
  lines: (BatchLine & { /** More about it, on a line of its own. */ detail?: string })[];
}

export interface VideoPlayerProps {
  video: Json<Omit<ShownVideo, 'words'>>;
  /** What is said in it, for whoever cannot hear it. */
  words: string | null;
  /** To stand after "Play": "the video of Opening Night". */
  name: string;
}

export interface MapsLinkProps {
  place: Place;
  /** Which place, for whoever hears the link on its own. */
  of: string;
}

export interface Tab {
  name: string;
  href: string;
  current: boolean;
  icon?: Icon;
}

export type Counted = Pick<Show, 'capacity' | 'sold' | 'held' | 'available'>;

export interface ShowHeroProps {
  show: Show;
  heading: ReactNode;
  /** In place of the number sold, for a show nobody can buy yet. */
  instead?: ReactNode;
  selling?: boolean;
}

export interface NoAccessProps {
  to?: string;
  cannot?: string;
  who?: string;
}

export interface SlipLine {
  key: string;
  name: ReactNode;
  /** Left out while it is on its way. */
  minor?: number;
  /** Said below the total when someone points at the line, or moves the keyboard to it. */
  about?: string;
}

export interface SlipProps {
  title: string;
  lines: SlipLine[];
  total: SlipLine;
  currency: string;
  /** Shown below the total until a line is pointed at. */
  children?: ReactNode;
}

export interface LongListProps {
  /** Of `useList`. */
  list: { pages: unknown[]; next: NextPage };
  /** How many there are and what they are called, read out when more have come: "60 orders shown". */
  shown: number;
  what: string;
  /** The rows. Each of them is an `li`. */
  children: ReactNode;
}

export interface MissingProps {
  /** What the address asked for: "event". */
  what: string;
  as?: 'h1' | 'h2';
  /** The list it would have been in. */
  href: string;
  children: string;
}

export interface FileFieldProps {
  label: string;
  /** "Choose a video" */
  choose: string;
  /** Media types, as in `accept`. */
  types: readonly string[];
  hint: ReactNode;
  upload: FileUpload;
  doing: Record<Progress['step'], string>;
  /** As it is now, to stand beside the words. */
  children?: ReactNode;
  /** What else can be done with it, while nothing is on its way. */
  aside?: ReactNode;
}

export interface CheckChipsProps<Value extends string> {
  legend: ReactNode;
  hint?: string;
  options: readonly Value[];
  chosen: readonly Value[];
  /** No more than this many. */
  most?: number;
  name(value: Value): string;
  /** What else to say of one, quietly. */
  note?(value: Value): string | undefined;
  onChange(chosen: Value[]): void;
}

export interface RadioProps<Value extends string> extends Pick<
  CheckChipsProps<Value>,
  'legend' | 'hint' | 'options' | 'name'
> {
  /** Null: none yet. */
  value: Value | null;
  onChange(value: Value): void;
}
