'use client';
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { Autocomplete } from 'react-aria-components/Autocomplete';
import { Input } from 'react-aria-components/Input';
import {
  Collection,
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
} from 'react-aria-components/ListBox';
import { SearchField } from 'react-aria-components/SearchField';
import { Ours } from '@/common/components/aria/drop';
import { hasMouse, OptionText } from '@/common/components/aria/select';
import { SEARCH_INPUT, SearchFace } from '@/common/components/field';
import { Poster } from '@/common/components/poster';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { plural } from '@/common/helpers/format';
import type { Suggestion, SuggestionGroup } from '@/common/types/suggestion';

interface Props {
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

/**
 * A search box with a list of pages under it. The keyboard stays in the box: the arrows go through the list, Enter opens what they stand on, and
 * without that it sends the form around it. The list hangs on the nearest element with a position. On a phone it takes all the room over the keyboard.
 */
export const SuggestField = ({
  label,
  placeholder,
  maxLength,
  typed,
  onType,
  onClear,
  groups,
  open,
  onOpenChange,
  onChoose,
}: Props) => {
  const input = useRef<HTMLInputElement>(null);
  const isShown = open && groups.length > 0;

  // What somebody typed before our code was here is in the box, and React would write over it
  useLayoutEffect(() => {
    const early = input.current?.value ?? '';
    if (early !== typed) {
      onType(early);
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, when it arrives
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    switch (event.key) {
      case KEYBOARD_KEY.ESCAPE:
        if (!isShown && !typed) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        // The first closes the list, and the next clears the box
        if (isShown) {
          onOpenChange(false);
        } else {
          onClear();
        }
        return;
      case KEYBOARD_KEY.ARROW_DOWN:
        if (isShown) {
          return;
        }
        // Only opens it. The library would mark the first in a list that it does not listen to yet, and Enter would not know of it
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(true);
        return;
      case KEYBOARD_KEY.ENTER:
        // The library opens the marked page, and the browser would send the form on top of that
        if (input.current?.hasAttribute('aria-activedescendant')) {
          event.preventDefault();
        }
        return;
      case KEYBOARD_KEY.TAB:
        // The links in the list are not on the way to what comes next
        onOpenChange(false);
    }
  };

  return (
    <Ours>
      <div
        onKeyDownCapture={onKeyDown}
        onBlur={({ currentTarget, relatedTarget }) => {
          if (!currentTarget.contains(relatedTarget)) {
            onOpenChange(false);
          }
        }}
      >
        <Autocomplete
          inputValue={typed}
          onInputChange={(text) => {
            onType(text);
            onOpenChange(true);
          }}
          disableAutoFocusFirst
        >
          <SearchField aria-label={label} maxLength={maxLength}>
            <SearchFace onClear={onClear}>
              <Input
                ref={input}
                placeholder={placeholder}
                autoCapitalize="none"
                enterKeyHint="search"
                onFocus={() => onOpenChange(true)}
                onClick={() => onOpenChange(true)}
                className={`${SEARCH_INPUT} !text-[1.0625rem] placeholder:text-mute`}
              />
            </SearchFace>
          </SearchField>
          {isShown && (
            <Suggested
              groups={groups}
              onChoose={(href) => {
                // Puts the phone's keyboard away
                if (!hasMouse()) {
                  input.current?.blur();
                }
                onChoose(href);
              }}
            />
          )}
        </Autocomplete>
        <output className="sr-only">
          {isShown && plural(groups.flatMap(({ options }) => options).length, 'suggestion')}
        </output>
      </div>
    </Ours>
  );
};

const Suggested = ({
  groups,
  onChoose,
}: {
  groups: SuggestionGroup[];
  onChoose(href: string): void;
}) => (
  <div
    ref={keepOverKeyboard}
    // It only hears what happens to the links in it
    role="presentation"
    className="suggest"
    // The box keeps the keyboard while somebody presses here
    onMouseDown={(event) => event.preventDefault()}
    // The library presses the link itself, for the keyboard as well, and has prevented the press before that. With a key held it opens elsewhere
    onClick={(event) => {
      const link = (event.target as Element).closest('a');
      if (
        !link ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      onChoose(link.pathname + link.search);
    }}
  >
    <ListBox aria-label="Suggestions" items={groups} className="outline-none">
      {({ title, hideTitle, options }) => (
        <ListBoxSection id={title} aria-label={title}>
          {!hideTitle && (
            <Header className="px-3 pt-3 pb-1 text-[0.9375rem] font-semibold text-mute">
              {title}
            </Header>
          )}
          <Collection items={options}>
            {(option) => (
              <ListBoxItem
                id={option.href}
                href={option.href}
                textValue={option.label}
                className="drop-option suggest-option"
              >
                <Face {...option} />
                <span className="min-w-0">
                  <OptionText {...option} />
                </span>
              </ListBoxItem>
            )}
          </Collection>
        </ListBoxSection>
      )}
    </ListBox>
  </div>
);

const Face = ({ Icon, poster }: Suggestion) => {
  if (poster) {
    return <Poster {...poster} className="h-12 w-10 shrink-0" />;
  }
  return (
    <span className="grid w-10 shrink-0 place-items-center">
      {Icon && <Icon className="size-5" />}
    </span>
  );
};

/** Tells the list how much room there is: down to the end of the window, or on a phone to the keyboard, which no style can measure. */
const keepOverKeyboard = (list: HTMLElement | null) => {
  const view = window.visualViewport;
  if (!list || !view) {
    return;
  }
  // Where the field sticks to the top, it goes there at once: half a phone is too little for a title and a list
  const frame = list.offsetParent;
  if (frame && getComputedStyle(frame).position === 'sticky') {
    window.scrollBy({ top: frame.getBoundingClientRect().top, behavior: 'instant' });
  }
  const measure = () =>
    list.style.setProperty(
      '--room',
      `${Math.floor(view.offsetTop + view.height - list.getBoundingClientRect().top)}px`,
    );
  measure();
  const gone = new AbortController();
  view.addEventListener('resize', measure, gone);
  view.addEventListener('scroll', measure, gone);
  window.addEventListener('scroll', measure, gone);
  return () => gone.abort();
};
