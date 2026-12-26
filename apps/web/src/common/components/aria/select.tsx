'use client';
import {
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from 'react';
import { Autocomplete } from 'react-aria-components/Autocomplete';
import { Input } from 'react-aria-components/Input';
import { Label } from 'react-aria-components/Label';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { SearchField } from 'react-aria-components/SearchField';
import { Select as AriaSelect, SelectStateContext } from 'react-aria-components/Select';
import {
  AriaProviders,
  DropButton,
  DropHelpText,
  DropPopup,
  labelClass,
} from '@/common/components/aria/drop';
import { DROP_LOOK } from '@/common/constants/looks';
import { findMatches, findMatchesOrTyped } from '@/common/helpers/option-search';
import type { SearchableSelectProps, SelectProps } from '@/common/types/components';
import type { Option } from '@/common/types/helpers';

const MAX_OPTIONS_WITHOUT_SEARCH = 10;

export const Select = ({
  value,
  options,
  searchable = options.length > MAX_OPTIONS_WITHOUT_SEARCH,
  allowOther = false,
  look,
  ...rest
}: SelectProps) => {
  const selected = options.find((option) => option.value === value);
  const typedValue = allowOther && value ? value : null;
  const filterOptions = allowOther ? findMatchesOrTyped : findMatches;
  return (
    <SearchableSelect
      {...rest}
      look={look}
      value={value}
      valueText={selected?.label ?? typedValue}
      isActive={look === DROP_LOOK.PILL && value !== options[0]?.value}
      searchLabel={searchable || allowOther ? 'Search' : null}
      emptyText={allowOther ? 'Type a name.' : 'Nothing matches that.'}
      findOptions={(typed) => filterOptions(options, typed)}
    />
  );
};

export const OptionText = ({ label, note }: Pick<Option, 'label' | 'note'>) => (
  <>
    <span className="block">{label}</span>
    {note && (
      <span className="block text-[0.9375rem] leading-snug font-normal text-mute">{note}</span>
    )}
  </>
);

/** The library has no empty key, and "any" is one of ours. */
export const toOptionKey = (value: string) => `=${value}`;
export const fromOptionKey = (key: unknown) => String(key).slice(1);

/** On a touch screen the search box waits for a tap, or the keyboard would cover the list. */
export const hasMouse = () =>
  typeof document !== 'undefined' && matchMedia('(pointer: fine)').matches;

export const SearchableList = ({
  label,
  placeholder,
  typed,
  onType,
  children,
}: {
  label: string;
  placeholder: string;
  typed: string;
  onType(typed: string): void;
  children: ReactNode;
}) => (
  <Autocomplete inputValue={typed} onInputChange={onType}>
    {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- somebody just opened it to type here */}
    <SearchField aria-label={label} autoFocus={hasMouse()}>
      <Input placeholder={placeholder} className="drop-search" />
    </SearchField>
    {children}
  </Autocomplete>
);

export const NoOptionsText = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-3 text-mute">{children}</p>
);

/** Whoever uses it finds the options for what was typed. */
export const SearchableSelect = ({
  value,
  valueText,
  searchLabel,
  emptyText,
  startAt = '',
  findOptions,
  onChange,
  label,
  hideLabel,
  disabled,
  ...rest
}: SearchableSelectProps) => {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');
  const options = findOptions(typed);
  const isValueListed = options.some((option) => option.value === value);
  const list = (
    <OptionList listRef={listRef} label={label} options={options} emptyText={emptyText} />
  );
  return (
    <AriaProviders>
      <AriaSelect
        className="min-w-0"
        isDisabled={disabled}
        value={toOptionKey(value)}
        onChange={(key) => {
          if (key !== null && key !== toOptionKey(value)) {
            onChange(fromOptionKey(key));
          }
        }}
      >
        <Label className={labelClass({ hideLabel, look: rest.look })}>{label}</Label>
        <DropButton {...rest} id={id} buttonRef={buttonRef} valueText={valueText} />
        <DropHelpText id={id} {...rest} />
        <DropPopup buttonRef={buttonRef} title={label}>
          {searchLabel ? (
            <SearchableList
              label={`${searchLabel}: ${label}`}
              placeholder={searchLabel}
              typed={typed}
              onType={setTyped}
            >
              {list}
              <InitialOption
                optionKey={toOptionKey(isValueListed ? value : startAt)}
                listRef={listRef}
                onClosed={() => setTyped('')}
              />
            </SearchableList>
          ) : (
            list
          )}
        </DropPopup>
      </AriaSelect>
    </AriaProviders>
  );
};

const OptionList = ({
  listRef,
  label,
  options,
  emptyText,
}: {
  listRef: RefObject<HTMLDivElement | null>;
  label: string;
  options: Option[];
  emptyText: string;
}) => (
  <ListBox
    ref={listRef}
    aria-label={label}
    items={options.map((option) => ({ ...option, id: toOptionKey(option.value) }))}
    className="drop-list"
    renderEmptyState={() => <NoOptionsText>{emptyText}</NoOptionsText>}
  >
    {(option) => (
      <ListBoxItem id={option.id} textValue={option.label} className="drop-option">
        <OptionText label={option.label} note={option.note} />
      </ListBoxItem>
    )}
  </ListBox>
);

/** Starts the list at an option: with a search box over it, the library would start at the top. `onClosed` comes when the list has left the screen, which takes a sheet a moment. */
const InitialOption = ({
  optionKey,
  listRef,
  onClosed,
}: {
  optionKey: string;
  listRef: RefObject<HTMLDivElement | null>;
  onClosed(): void;
}) => {
  const state = useContext(SelectStateContext);
  const goToOption = useEffectEvent(() => {
    state?.selectionManager.setFocusedKey(optionKey);
    const option = listRef.current?.querySelector<HTMLElement>(
      `[data-key="${CSS.escape(optionKey)}"]`,
    );
    // Not `scrollIntoView`, which would move the page as well
    if (option) {
      listRef.current?.scrollTo({ top: option.offsetTop - listRef.current.offsetTop });
    }
  });
  const handleClosed = useEffectEvent(onClosed);
  useEffect(() => {
    goToOption();
    return () => handleClosed();
  }, []);
  return null;
};
