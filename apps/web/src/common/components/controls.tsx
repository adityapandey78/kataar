'use client';
import dynamic from 'next/dynamic';
import { type ComponentType, createContext, use, useDeferredValue } from 'react';
import type { InlineChoiceProps } from '@/common/types/components';

// The library is heavy, so it comes after the page. The server still draws the controls.

/**
 * A control that is told something new before its code is here, for example because it is now known who is signed in, would lose what the server
 * drew: React leaves a blank in its place, and the keyboard is thrown out of it. Deferred, the news waits for the code. No longer than that:
 * what somebody chose has to show at once.
 * Every control writes out its own `dynamic(() => import(...))`, because Next.js only then finds the code and asks the browser for it early.
 */
const keepUntilLoaded = <Props extends object>(
  load: (markLoaded: <Loaded>(control: Loaded) => Loaded) => ComponentType<Props>,
) => {
  let isLoaded = false;
  const Control = load((control) => {
    isLoaded = true;
    return control;
  });
  return (props: Props) => {
    const control = <Control {...props} />;
    const deferredControl = useDeferredValue(isLoaded ? null : control);
    return isLoaded ? control : deferredControl;
  };
};

/** A line for the label, and the field as high as it is in the organizer's pages. `data-coming`: whoever wants to give it the keyboard has to wait. */
const FieldPlace = () => (
  <span aria-hidden data-coming="" className="block h-[calc(1lh+3.375rem)]" />
);
const PillPlace = () => <span aria-hidden className="block h-11 w-28 shrink-0" />;
const HelpPlace = () => <span aria-hidden className="help" />;
const MenuPlace = () => <span aria-hidden className="btn invisible w-11 !px-0" data-size="small" />;
const WideMenuPlace = () => (
  <span aria-hidden className="btn invisible w-14 !px-0 sm:w-30" data-size="small" />
);
const SearchPlace = () => <span aria-hidden data-coming="" className="field block" />;
const SeekBarPlace = () => <span aria-hidden className="seek" />;

export const Select = keepUntilLoaded((markLoaded) =>
  dynamic(() => import('@/common/components/aria/select').then((file) => markLoaded(file.Select)), {
    loading: FieldPlace,
  }),
);
export const SearchableSelect = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/select').then((file) => markLoaded(file.SearchableSelect)),
    {
      loading: FieldPlace,
    },
  ),
);
export const DatePicker = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/date-picker').then((file) => markLoaded(file.DatePicker)),
    { loading: FieldPlace },
  ),
);
export const DateRangePicker = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/date-picker').then((file) =>
        markLoaded(file.DateRangePicker),
      ),
    { loading: FieldPlace },
  ),
);
export const DaysPill = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/date-picker').then((file) =>
        markLoaded(file.DateRangePicker),
      ),
    { loading: PillPlace },
  ),
);
export const TimePicker = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/time-picker').then((file) => markLoaded(file.TimePicker)),
    { loading: FieldPlace },
  ),
);
export const DaysFilter = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/days-filter').then((file) => markLoaded(file.DaysFilter)),
    { loading: PillPlace },
  ),
);
export const Help = keepUntilLoaded((markLoaded) =>
  dynamic(() => import('@/common/components/aria/help').then((file) => markLoaded(file.Help)), {
    loading: HelpPlace,
  }),
);
export const DropMenu = keepUntilLoaded((markLoaded) =>
  dynamic(() => import('@/common/components/aria/drop').then((file) => markLoaded(file.DropMenu)), {
    loading: MenuPlace,
  }),
);
export const WideMenu = keepUntilLoaded((markLoaded) =>
  dynamic(() => import('@/common/components/aria/drop').then((file) => markLoaded(file.DropMenu)), {
    loading: WideMenuPlace,
  }),
);
export const SuggestField = keepUntilLoaded((markLoaded) =>
  dynamic(
    () => import('@/common/components/aria/suggest').then((file) => markLoaded(file.SuggestField)),
    { loading: SearchPlace },
  ),
);
export const SeekBar = keepUntilLoaded((markLoaded) =>
  dynamic(
    () => import('@/common/components/aria/seek-bar').then((file) => markLoaded(file.SeekBar)),
    {
      loading: SeekBarPlace,
    },
  ),
);

const ValueText = createContext('');
/** Until its code is here it is only text. Nobody should see a sentence with a hole in it. */
const PlainText = () => <span className="title-word">{use(ValueText)}</span>;
const LoadedInlineSelect = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/inline-select').then((file) =>
        markLoaded(file.InlineSelect),
      ),
    {
      loading: PlainText,
    },
  ),
);
const LoadedInlineDaysSelect = keepUntilLoaded((markLoaded) =>
  dynamic(
    () =>
      import('@/common/components/aria/inline-select').then((file) =>
        markLoaded(file.InlineDaysSelect),
      ),
    {
      loading: PlainText,
    },
  ),
);
const withPlainText =
  <Props extends InlineChoiceProps>(Control: ComponentType<Props>) =>
  (props: Props) => {
    return (
      <ValueText value={props.valueText}>
        <Control {...props} />
      </ValueText>
    );
  };
export const InlineSelect = withPlainText(LoadedInlineSelect);
export const InlineDaysSelect = withPlainText(LoadedInlineDaysSelect);

/** Only when the browser does not let us copy, so its place is not kept. */
export const CopyByHand = dynamic(() =>
  import('@/common/components/aria/copy-by-hand').then((file) => file.CopyByHand),
);
