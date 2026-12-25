'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { DaysCalendar } from '@/common/components/aria/date-picker';
import { DropPopup, Ours } from '@/common/components/aria/drop';
import {
  hasMouse,
  keyOf,
  NothingListed,
  OptionText,
  Searched,
  valueOf,
} from '@/common/components/aria/select';
import { OPTIONS_LAYOUT } from '@/common/constants/looks';
import type { DayRange, Limits } from '@/common/helpers/calendar';
import { answerPress } from '@/common/helpers/early-press';
import type { Option } from '@/common/helpers/listbox';

export interface WordProps {
  /** The question that it answers, over what opens: "Which city?" */
  title: string;
  /** The word itself. */
  shown: string;
  /** False for "any day": it says that nothing was chosen. */
  set: boolean;
}

/** A word in a sentence, and what it can be changed to. */
const Word = ({
  title,
  shown,
  set,
  children,
}: WordProps & { children(close: () => void): ReactNode }) => {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => answerPress(button.current), []);
  return (
    <Ours>
      <DialogTrigger>
        <Button ref={button} className="title-word" data-any={set ? undefined : ''}>
          {shown}
        </Button>
        <DropPopup button={button} title={title} className="choices">
          <Dialog aria-label={title} className="contents">
            {({ close }) => children(close)}
          </Dialog>
        </DropPopup>
      </DialogTrigger>
    </Ours>
  );
};

interface WordChoiceProps extends WordProps {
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

/** A word that is one of a list. */
export const WordChoice = ({ title, shown, set, ...rest }: WordChoiceProps) => (
  <Word title={title} shown={shown} set={set}>
    {(close) => <Choices {...rest} title={title} onDone={close} />}
  </Word>
);

/** What was typed is forgotten when it closes. */
const Choices = ({
  title,
  value,
  onChange,
  find,
  search,
  nothing,
  tiles,
  onDone,
}: Omit<WordChoiceProps, 'shown' | 'set'> & { onDone(): void }) => {
  const [typed, setTyped] = useState('');
  const list = (
    <Options
      label={title}
      value={value}
      options={find(typed)}
      nothing={nothing}
      tiles={tiles}
      // On a computer the box has the keyboard
      takesFocus={!search || !hasMouse()}
      onChoose={(chosen) => {
        onDone();
        if (chosen !== value) {
          onChange(chosen);
        }
      }}
    />
  );
  if (!search) {
    return list;
  }
  return (
    <Searched label={search} asks={search} typed={typed} onType={setTyped}>
      {list}
    </Searched>
  );
};

const DATES = 'dates';

interface WordDaysProps extends WordProps, Limits {
  /** The usual days. The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

/** A word that is a day or some days: one of the usual, or out of a calendar that takes the place of the list. */
export const WordDays = ({ title, shown, set, ...rest }: WordDaysProps) => (
  <Word title={title} shown={shown} set={set}>
    {(close) => <Days {...rest} title={title} onDone={close} />}
  </Word>
);

const Days = ({
  title,
  options,
  value,
  onChange,
  min,
  max,
  onDone,
}: Omit<WordDaysProps, 'shown' | 'set'> & { onDone(): void }) => {
  const [asked, setAsked] = useState(typeof value !== 'string');
  if (asked) {
    const change = (days: DayRange | null) => onChange(days ?? options[0]!.value);
    return (
      <div className="p-2.5">
        <DaysCalendar
          min={min}
          max={max}
          value={typeof value === 'string' ? null : value}
          onChange={change}
          onDone={onDone}
        />
      </div>
    );
  }
  return (
    <Options
      label={title}
      value={value as string}
      options={[...options, { value: DATES, label: 'Choose dates' }]}
      takesFocus
      onChoose={(chosen) => {
        if (chosen === DATES) {
          return setAsked(true);
        }
        onDone();
        if (chosen !== value) {
          onChange(chosen);
        }
      }}
    />
  );
};

interface OptionsProps {
  label: string;
  value: string;
  options: Option[];
  nothing?: string;
  tiles?: boolean;
  takesFocus: boolean;
  onChoose(value: string): void;
}

/** The library keeps quiet when somebody chooses what is chosen already. For them it is a way to close the list. */
const TELL_ALWAYS = { allowDuplicateSelectionEvents: true };

const Options = ({
  label,
  value,
  options,
  nothing,
  tiles = false,
  takesFocus,
  onChoose,
}: OptionsProps) => {
  return (
    <ListBox
      {...TELL_ALWAYS}
      aria-label={label}
      items={options.map((option) => ({ ...option, id: keyOf(option.value) }))}
      layout={tiles ? OPTIONS_LAYOUT.TILES : OPTIONS_LAYOUT.LIST}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[keyOf(value)]}
      onSelectionChange={(keys) => {
        const [key] = keys;
        if (key !== undefined) {
          onChoose(valueOf(key));
        }
      }}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- somebody just opened it to choose
      autoFocus={takesFocus}
      className={`drop-list ${tiles ? 'drop-tiles' : ''}`}
      renderEmptyState={() => <NothingListed>{nothing}</NothingListed>}
    >
      {({ id, Icon, ...option }) => (
        <ListBoxItem id={id} textValue={option.label} className="drop-option">
          {Icon && <Icon className="mb-1.5 size-6" />}
          <OptionText {...option} />
        </ListBoxItem>
      )}
    </ListBox>
  );
};
