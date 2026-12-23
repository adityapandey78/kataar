'use client';
import { type RefObject, useContext, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Autocomplete } from 'react-aria-components/Autocomplete';
import { Input } from 'react-aria-components/Input';
import { Label } from 'react-aria-components/Label';
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox';
import { Select as AriaSelect, SelectStateContext } from 'react-aria-components/Select';
import { SearchField } from 'react-aria-components/SearchField';
import { DropButton, type DropLabels, DropNote, DropPopup, labelClass, Ours } from '@/common/components/aria/drop';
import { matching, matchingOrOwn, type Option } from '@/common/helpers/listbox';

const SEARCH_ABOVE = 10;

interface SelectProps extends DropLabels {
  value: string;
  options: Option[];
  onChange(value: string): void;
  /** Left out: when there are more than ten options. */
  searchable?: boolean;
  /** Offers what was typed when the list does not have it. */
  allowOther?: boolean;
  placeholder?: string;
}

/** One of a list. */
export function Select({ value, options, searchable = options.length > SEARCH_ABOVE, allowOther = false, look, ...rest }: SelectProps) {
  const chosen = options.find((option) => option.value === value);
  const own = allowOther && value ? value : null;
  const find = allowOther ? matchingOrOwn : matching;
  return (
    <Choice
      {...rest}
      look={look}
      value={value}
      shown={chosen?.label ?? own}
      set={look === 'pill' && value !== options[0]?.value}
      search={searchable || allowOther ? 'Search' : null}
      nothing={allowOther ? 'Type a name.' : 'Nothing matches that.'}
      find={(typed) => find(options, typed)}
    />
  );
}

interface ChoiceProps extends DropLabels {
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

/** The library has no empty key, and "any" is one of ours. */
const keyOf = (value: string) => `=${value}`;
const valueOf = (key: unknown) => String(key).slice(1);
/** On a touch screen the box waits for a tap, or the keyboard would cover the list. */
const hasMouse = () => matchMedia('(pointer: fine)').matches;

/** The list behind every select. */
export function Choice({ value, shown, search, nothing, startAt = '', find, onChange, label, hideLabel, disabled, ...rest }: ChoiceProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const listed = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');
  const options = find(typed).map((option) => ({ ...option, id: keyOf(option.value) }));
  const list = (
    <ListBox ref={listed} aria-label={label} items={options} className="drop-list" renderEmptyState={() => <p className="px-3 py-3 text-mute">{nothing}</p>}>
      {({ id: key, label: name, note }) => (
        <ListBoxItem id={key} textValue={name} className="drop-option">
          <span className="block">{name}</span>
          {note && <span className="block text-[0.9375rem] leading-snug font-normal text-mute">{note}</span>}
        </ListBoxItem>
      )}
    </ListBox>
  );
  return (
    <Ours>
      <AriaSelect
        className="min-w-0"
        isDisabled={disabled}
        value={keyOf(value)}
        onChange={(key) => key !== null && key !== keyOf(value) && onChange(valueOf(key))}
      >
        <Label className={labelClass({ hideLabel, look: rest.look })}>{label}</Label>
        <DropButton {...rest} id={id} button={button} shown={shown} />
        <DropNote id={id} {...rest} />
        <DropPopup button={button} title={label}>
          {search ? (
            <Autocomplete inputValue={typed} onInputChange={setTyped}>
              {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- somebody just opened it to type here */}
              <SearchField aria-label={`${search}: ${label}`} autoFocus={typeof document !== 'undefined' && hasMouse()}>
                <Input placeholder={search} className="drop-search" />
              </SearchField>
              {list}
              <StartAt at={keyOf(options.some((option) => option.value === value) ? value : startAt)} list={listed} onGone={() => setTyped('')} />
            </Autocomplete>
          ) : (
            list
          )}
        </DropPopup>
      </AriaSelect>
    </Ours>
  );
}

/** With a box over it, the library starts a list at the top. `onGone` comes when the list has left the screen, which takes a sheet a moment. */
function StartAt({ at, list, onGone }: { at: string; list: RefObject<HTMLDivElement | null>; onGone(): void }) {
  const state = useContext(SelectStateContext);
  const start = useEffectEvent(() => {
    state?.selectionManager.setFocusedKey(at);
    const option = list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(at)}"]`);
    // Not `scrollIntoView`, which would move the page as well
    if (option) list.current?.scrollTo({ top: option.offsetTop - list.current.offsetTop });
  });
  const end = useEffectEvent(onGone);
  useEffect(() => {
    start();
    return () => end();
  }, []);
  return null;
}
