'use client';
import { type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from 'react';
import { Drop, type DropLabels, useDrop } from '@/common/components/drop';
import { matching, matchingOrOwn, movedTo, type Option, typedTo } from '@/common/helpers/listbox';

const SEARCH_ABOVE = 10;
/** Letters typed closer together than this are one word. */
const WORD_MS = 600;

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
  /** Where the list starts while nothing is chosen. */
  startAt?: string;
  find(typed: string): Option[];
  onChange(value: string): void;
}

/** Pressing an option must not take the keyboard away from what named it. */
const keepKeyboard = (event: MouseEvent) => event.preventDefault();
const isLetter = (event: KeyboardEvent) => event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey;

/** Scrolls the list alone. `scrollIntoView` moves the page as well, and the popup with it, away from the pointer. */
function reveal(list: Element | null, option: Element | null | undefined, centred = false) {
  if (!list || !option) return;
  const [around, own] = [list.getBoundingClientRect(), option.getBoundingClientRect()];
  const [above, below] = [own.top - around.top, own.bottom - around.bottom];
  if (centred) list.scrollTop += (above + below) / 2;
  else list.scrollTop += Math.min(above, 0) + Math.max(below, 0);
}

/** The list behind every select. The keyboard stays on one element, which names the option it is on. */
export function Choice({ value, search, nothing, startAt, find, onChange, ...rest }: ChoiceProps) {
  const id = useId();
  const drop = useDrop();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const word = useRef({ text: '', at: 0 });
  const [typed, setTyped] = useState('');
  const [active, setActive] = useState(0);
  const options = drop.open ? find(typed) : [];

  const start = (text: string) => {
    const all = find(text);
    const at = (wanted: string | undefined) => all.findIndex((option) => option.value === wanted);
    setTyped(text);
    setActive(Math.max(text ? 0 : at(value), text ? 0 : at(startAt), 0));
  };
  const choose = (option: Option | undefined) => {
    if (!option) return;
    popup.current?.hidePopover();
    if (option.value !== value) onChange(option.value);
  };

  const onShown = () => {
    // On a touch screen the box waits for a tap, or the keyboard would cover the list
    const target = box.current && matchMedia('(pointer: fine)').matches ? box.current : button.current;
    target?.focus({ preventScroll: true });
    reveal(list.current, list.current?.querySelector('[data-active]'), true);
  };
  useEffect(() => {
    reveal(list.current, document.getElementById(`${id}-option-${active}`));
  }, [active, id]);

  const jump = (letter: string) => {
    const now = Date.now();
    word.current = { text: now - word.current.at > WORD_MS ? letter : word.current.text + letter, at: now };
    setActive(typedTo(find(''), active, word.current.text));
  };
  const whenClosed = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      popup.current?.showPopover();
    } else if (isLetter(event)) {
      event.preventDefault();
      popup.current?.showPopover();
      if (search) start(event.key);
      else jump(event.key);
    }
  };
  const whenOpen = (event: KeyboardEvent) => {
    // Home and End belong to the text while there is some
    const moved = typed && (event.key === 'Home' || event.key === 'End') ? null : movedTo(event.key, active, options.length);
    if (moved !== null) {
      event.preventDefault();
      setActive(moved);
    } else if (event.key === 'Enter' || (event.key === ' ' && !search)) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Tab') {
      popup.current?.hidePopover();
    } else if (isLetter(event)) {
      // The letter lands in the box, which takes the keyboard before the letter is typed
      if (search) return box.current?.focus();
      event.preventDefault();
      jump(event.key);
    }
  };

  const optionId = (index: number) => `${id}-option-${index}`;
  const listId = `${id}-list`;
  const on = drop.open && options[active] ? optionId(active) : undefined;
  return (
    <Drop
      {...rest}
      {...drop}
      onBeforeToggle={(event) => {
        if (event.newState === 'open') start('');
        drop.onBeforeToggle(event);
      }}
      onShown={onShown}
      id={id}
      popup={popup}
      button={{
        ref: button,
        role: 'combobox',
        'aria-haspopup': search ? 'dialog' : 'listbox',
        'aria-labelledby': `${id}-label`,
        'aria-invalid': rest.error ? true : undefined,
        ...(!search && { 'aria-controls': listId, 'aria-activedescendant': on }),
        onKeyDown: (event) => (drop.open ? whenOpen(event) : whenClosed(event)),
      }}
      panel={search ? { role: 'dialog', 'aria-labelledby': `${id}-label` } : {}}
    >
      {search && (
        <input
          ref={box}
          type="text"
          role="combobox"
          aria-expanded
          aria-autocomplete="list"
          aria-label={`${search}: ${rest.label}`}
          aria-controls={listId}
          aria-activedescendant={on}
          placeholder={search}
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setActive(0);
          }}
          onKeyDown={whenOpen}
          className="drop-search"
        />
      )}
      {/* No element is a list of choices that can be styled in every browser */}
      {/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events -- see above; the keys are heard where the keyboard is */}
      <div ref={list} id={listId} role="listbox" tabIndex={-1} aria-labelledby={`${id}-label`} className="drop-list" onMouseDown={keepKeyboard}>
        {options.map((option, index) => (
          <div
            key={option.value}
            id={optionId(index)}
            role="option"
            tabIndex={-1}
            aria-selected={option.value === value}
            data-active={index === active || undefined}
            className="drop-option"
            onPointerMove={() => index !== active && setActive(index)}
            onClick={() => choose(option)}
          >
            <span className="block">{option.label}</span>
            {option.note && <span className="block text-[0.9375rem] leading-snug font-normal text-mute">{option.note}</span>}
          </div>
        ))}
      </div>
      {/* oxlint-enable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events */}
      {options.length === 0 && <p className="px-3 py-3 text-mute">{nothing}</p>}
      {search && <output className="sr-only">{typed && (options.length === 1 ? '1 choice' : `${options.length} choices`)}</output>}
    </Drop>
  );
}
