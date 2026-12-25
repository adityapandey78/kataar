'use client';
import dynamic from 'next/dynamic';
import { type ComponentType, createContext, use, useDeferredValue } from 'react';
import type { WordProps } from '@/common/components/aria/word';

// The controls that stand on React Aria. The library weighs half as much as a page, and nobody needs it before the first press,
// so it comes after the page. The server still draws the controls. Until the library is here on a later page, their place is kept.

/**
 * A control that is told something new before its code is here, for example because it is now known who is signed in, would lose what the server
 * drew: React leaves a blank in its place, and the keyboard is thrown out of it. Deferred, the news waits for the code. No longer than that:
 * what somebody chose has to show at once.
 * Every control writes out its own `dynamic(() => import(...))`, because Next.js only then finds the code and asks the browser for it early.
 */
const keepUntilLoaded = <Props extends object>(
  load: (arrived: <Loaded>(control: Loaded) => Loaded) => ComponentType<Props>,
) => {
  let isHere = false;
  const Control = load((control) => {
    isHere = true;
    return control;
  });
  return (props: Props) => {
    const control = <Control {...props} />;
    const deferred = useDeferredValue(isHere ? null : control);
    return isHere ? control : deferred;
  };
};

/** A line for the label, and the field as high as it is in the organizer's pages. `data-coming`: whoever wants to give it the keyboard has to wait. */
const Field = () => <span aria-hidden data-coming="" className="block h-[calc(1lh+3.375rem)]" />;
const Pill = () => <span aria-hidden className="block h-11 w-28 shrink-0" />;
const Mark = () => <span aria-hidden className="help" />;
const Face = () => <span aria-hidden className="btn invisible w-11 !px-0" data-size="small" />;
const SearchPlace = () => <span aria-hidden data-coming="" className="field block" />;
const Bar = () => <span aria-hidden className="seek" />;
const WideFace = () => (
  <span aria-hidden className="btn invisible w-14 !px-0 sm:w-30" data-size="small" />
);

export const Select = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/select').then((file) => arrived(file.Select)), {
    loading: Field,
  }),
);
/** A select whose list is made by whoever uses it. */
export const Choice = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/select').then((file) => arrived(file.Choice)), {
    loading: Field,
  }),
);
export const DatePicker = keepUntilLoaded((arrived) =>
  dynamic(
    () => import('@/common/components/aria/date-picker').then((file) => arrived(file.DatePicker)),
    { loading: Field },
  ),
);
/** A first and a last day. */
export const DateRangePicker = keepUntilLoaded((arrived) =>
  dynamic(
    () =>
      import('@/common/components/aria/date-picker').then((file) => arrived(file.DateRangePicker)),
    { loading: Field },
  ),
);
/** The same among other pills. */
export const DaysPill = keepUntilLoaded((arrived) =>
  dynamic(
    () =>
      import('@/common/components/aria/date-picker').then((file) => arrived(file.DateRangePicker)),
    { loading: Pill },
  ),
);
export const TimePicker = keepUntilLoaded((arrived) =>
  dynamic(
    () => import('@/common/components/aria/time-picker').then((file) => arrived(file.TimePicker)),
    { loading: Field },
  ),
);
export const DaysFilter = keepUntilLoaded((arrived) =>
  dynamic(
    () => import('@/common/components/aria/days-filter').then((file) => arrived(file.DaysFilter)),
    { loading: Pill },
  ),
);
export const Help = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/help').then((file) => arrived(file.Help)), {
    loading: Mark,
  }),
);
export const DropMenu = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/drop').then((file) => arrived(file.DropMenu)), {
    loading: Face,
  }),
);
/** With a word on its button. */
export const WideMenu = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/drop').then((file) => arrived(file.DropMenu)), {
    loading: WideFace,
  }),
);
/** A search box that suggests pages while somebody types. */
export const SuggestField = keepUntilLoaded((arrived) =>
  dynamic(
    () => import('@/common/components/aria/suggest').then((file) => arrived(file.SuggestField)),
    { loading: SearchPlace },
  ),
);
/** Where a video is, and the way to another moment of it. */
export const SeekBar = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/seek-bar').then((file) => arrived(file.SeekBar)), {
    loading: Bar,
  }),
);

const Shown = createContext('');
/** Until its code is here it is only text. Nobody should see a sentence with a hole in it. */
const Text = () => <span className="title-word">{use(Shown)}</span>;
const LoadedWordChoice = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/word').then((file) => arrived(file.WordChoice)), {
    loading: Text,
  }),
);
const LoadedWordDays = keepUntilLoaded((arrived) =>
  dynamic(() => import('@/common/components/aria/word').then((file) => arrived(file.WordDays)), {
    loading: Text,
  }),
);
const readable =
  <Props extends WordProps>(Word: ComponentType<Props>) =>
  (props: Props) => {
    return (
      <Shown value={props.shown}>
        <Word {...props} />
      </Shown>
    );
  };
export const WordChoice = readable(LoadedWordChoice);
export const WordDays = readable(LoadedWordDays);

/** Only when the browser does not let us copy, so its place is not kept. */
export const CopyByHand = dynamic(() =>
  import('@/common/components/aria/copy-by-hand').then((file) => file.CopyByHand),
);
