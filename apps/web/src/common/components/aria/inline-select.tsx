'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { DaysCalendar } from '@/common/components/aria/date-picker';
import { AriaProviders, DropPopup } from '@/common/components/aria/drop';
import {
  fromOptionKey,
  hasMouse,
  NoOptionsText,
  OptionText,
  SearchableList,
  toOptionKey,
} from '@/common/components/aria/select';
import { OPTIONS_LAYOUT } from '@/common/constants/looks';
import { replayEarlyPress } from '@/common/helpers/early-press';
import type {
  InlineChoiceProps,
  InlineDaysProps,
  InlineSelectProps,
  OptionsProps,
} from '@/common/types/components';

const CHOOSE_DATES = 'dates';

export const InlineSelect = ({ title, valueText, isActive, ...rest }: InlineSelectProps) => (
  <InlineDrop title={title} valueText={valueText} isActive={isActive}>
    {(close) => <SelectContent {...rest} title={title} onDone={close} />}
  </InlineDrop>
);

export const InlineDaysSelect = ({ title, valueText, isActive, ...rest }: InlineDaysProps) => (
  <InlineDrop title={title} valueText={valueText} isActive={isActive}>
    {(close) => <DaysContent {...rest} title={title} onDone={close} />}
  </InlineDrop>
);

const InlineDrop = ({
  title,
  valueText,
  isActive,
  children,
}: InlineChoiceProps & { children(close: () => void): ReactNode }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => replayEarlyPress(buttonRef.current), []);
  return (
    <AriaProviders>
      <DialogTrigger>
        <Button ref={buttonRef} className="title-word" data-any={isActive ? undefined : ''}>
          {valueText}
        </Button>
        <DropPopup buttonRef={buttonRef} title={title} className="choices">
          <Dialog aria-label={title} className="contents">
            {({ close }) => children(close)}
          </Dialog>
        </DropPopup>
      </DialogTrigger>
    </AriaProviders>
  );
};

/** What was typed is forgotten when it closes. */
const SelectContent = ({
  title,
  value,
  onChange,
  findOptions,
  searchLabel,
  emptyText,
  tiles,
  onDone,
}: Omit<InlineSelectProps, 'valueText' | 'isActive'> & { onDone(): void }) => {
  const [typed, setTyped] = useState('');
  const list = (
    <Options
      label={title}
      value={value}
      options={findOptions(typed)}
      emptyText={emptyText}
      tiles={tiles}
      // On a computer the search box has the keyboard
      takesFocus={!searchLabel || !hasMouse()}
      onChoose={(chosen) => {
        onDone();
        if (chosen !== value) {
          onChange(chosen);
        }
      }}
    />
  );
  if (!searchLabel) {
    return list;
  }
  return (
    <SearchableList label={searchLabel} placeholder={searchLabel} typed={typed} onType={setTyped}>
      {list}
    </SearchableList>
  );
};

const DaysContent = ({
  title,
  options,
  value,
  onChange,
  min,
  max,
  onDone,
}: Omit<InlineDaysProps, 'valueText' | 'isActive'> & { onDone(): void }) => {
  const [showsCalendar, setShowsCalendar] = useState(typeof value !== 'string');
  if (showsCalendar) {
    return (
      <div className="p-2.5">
        <DaysCalendar
          min={min}
          max={max}
          value={typeof value === 'string' ? null : value}
          onChange={(days) => onChange(days ?? options[0]!.value)}
          onDone={onDone}
        />
      </div>
    );
  }
  return (
    <Options
      label={title}
      value={value as string}
      options={[...options, { value: CHOOSE_DATES, label: 'Choose dates' }]}
      takesFocus
      onChoose={(chosen) => {
        if (chosen === CHOOSE_DATES) {
          return setShowsCalendar(true);
        }
        onDone();
        if (chosen !== value) {
          onChange(chosen);
        }
      }}
    />
  );
};

/** The library keeps quiet when somebody chooses what is chosen already. For them it is a way to close the list. */
const REPORT_SAME_CHOICE = { allowDuplicateSelectionEvents: true };

const Options = ({
  label,
  value,
  options,
  emptyText,
  tiles = false,
  takesFocus,
  onChoose,
}: OptionsProps) => (
  <ListBox
    {...REPORT_SAME_CHOICE}
    aria-label={label}
    items={options.map((option) => ({ ...option, id: toOptionKey(option.value) }))}
    layout={tiles ? OPTIONS_LAYOUT.TILES : OPTIONS_LAYOUT.LIST}
    selectionMode="single"
    disallowEmptySelection
    selectedKeys={[toOptionKey(value)]}
    onSelectionChange={(keys) => {
      const [key] = keys;
      if (key !== undefined) {
        onChoose(fromOptionKey(key));
      }
    }}
    // oxlint-disable-next-line jsx-a11y/no-autofocus -- somebody just opened it to choose
    autoFocus={takesFocus}
    className={`drop-list ${tiles ? 'drop-tiles' : ''}`}
    renderEmptyState={() => <NoOptionsText>{emptyText}</NoOptionsText>}
  >
    {({ id, Icon, ...option }) => (
      <ListBoxItem id={id} textValue={option.label} className="drop-option">
        {Icon && <Icon className="mb-1.5 size-6" />}
        <OptionText {...option} />
      </ListBoxItem>
    )}
  </ListBox>
);
