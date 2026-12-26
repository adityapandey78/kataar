'use client';
import {
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
  useLayoutEffect,
  useRef,
} from 'react';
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
import { AriaProviders } from '@/common/components/aria/drop';
import { hasMouse, OptionText } from '@/common/components/aria/select';
import { SEARCH_INPUT_CLASSES, SearchFrame } from '@/common/components/field';
import { Poster } from '@/common/components/poster';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { plural } from '@/common/helpers/format';
import { opensElsewhere } from '@/common/helpers/opens-elsewhere';
import type { SuggestProps } from '@/common/types/components';
import type { Suggestion, SuggestionGroup } from '@/common/types/suggestion';

/** The list hangs on the nearest element with a position. Enter without a marked entry sends the form around it. */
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
}: SuggestProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const isListShown = open && groups.length > 0;
  const suggestionCount = groups.flatMap(({ options }) => options).length;
  useKeepEarlyText(inputRef, typed, onType);

  const openSuggestion = (href: string) => {
    // Puts the phone's keyboard away
    if (!hasMouse()) {
      inputRef.current?.blur();
    }
    onChoose(href);
  };

  return (
    <AriaProviders>
      <div
        onKeyDownCapture={(event) =>
          handleKeyDown(event, {
            input: inputRef.current,
            isListShown,
            typed,
            onClear,
            onOpenChange,
          })
        }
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
            <SearchFrame onClear={onClear}>
              <Input
                ref={inputRef}
                placeholder={placeholder}
                autoCapitalize="none"
                enterKeyHint="search"
                onFocus={() => onOpenChange(true)}
                onClick={() => onOpenChange(true)}
                className={`${SEARCH_INPUT_CLASSES} !text-[1.0625rem] placeholder:text-mute`}
              />
            </SearchFrame>
          </SearchField>
          {isListShown && <SuggestionList groups={groups} onChoose={openSuggestion} />}
        </Autocomplete>
        <output className="sr-only">{isListShown && plural(suggestionCount, 'suggestion')}</output>
      </div>
    </AriaProviders>
  );
};

/** What somebody typed before our code was here is in the box, and React would write over it. */
const useKeepEarlyText = (
  inputRef: RefObject<HTMLInputElement | null>,
  typed: string,
  onType: (typed: string) => void,
) => {
  useLayoutEffect(() => {
    const earlyText = inputRef.current?.value ?? '';
    if (earlyText !== typed) {
      onType(earlyText);
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, when it arrives
  }, []);
};

/** Hears the keys of the search box before the library does. */
const handleKeyDown = (
  event: KeyboardEvent,
  {
    input,
    isListShown,
    typed,
    onClear,
    onOpenChange,
  }: Pick<SuggestProps, 'typed' | 'onClear' | 'onOpenChange'> & {
    input: HTMLInputElement | null;
    isListShown: boolean;
  },
) => {
  const keepFromLibrary = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  switch (event.key) {
    case KEYBOARD_KEY.ESCAPE:
      // The first closes the list, and the next clears the box
      if (isListShown) {
        keepFromLibrary();
        onOpenChange(false);
      } else if (typed) {
        keepFromLibrary();
        onClear();
      }
      return;
    case KEYBOARD_KEY.ARROW_DOWN:
      // Only opens it. The library would mark the first in a list that it does not listen to yet, and Enter would not know of it
      if (!isListShown) {
        keepFromLibrary();
        onOpenChange(true);
      }
      return;
    case KEYBOARD_KEY.ENTER:
      // The library opens the marked page, and the browser would send the form on top of that
      if (input?.hasAttribute('aria-activedescendant')) {
        event.preventDefault();
      }
      return;
    case KEYBOARD_KEY.TAB:
      // The links in the list are not on the way to what comes next
      onOpenChange(false);
  }
};

const SuggestionList = ({
  groups,
  onChoose,
}: {
  groups: SuggestionGroup[];
  onChoose(href: string): void;
}) => (
  <div
    ref={fitAboveKeyboard}
    // It only hears what happens to the links in it
    role="presentation"
    className="suggest"
    // The box keeps the keyboard while somebody presses here
    onMouseDown={(event) => event.preventDefault()}
    onClick={(event) => followLink(event, onChoose)}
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
                <SuggestionPicture {...option} />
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

/** The library presses the link itself, for the keyboard as well, and has prevented the press before that. With a key held the link opens elsewhere. */
const followLink = (event: MouseEvent, onChoose: (href: string) => void) => {
  const link = (event.target as Element).closest('a');
  if (!link || event.defaultPrevented || opensElsewhere(event)) {
    return;
  }
  event.preventDefault();
  onChoose(link.pathname + link.search);
};

const SuggestionPicture = ({ Icon, poster }: Suggestion) => {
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
const fitAboveKeyboard = (list: HTMLElement | null) => {
  const viewport = window.visualViewport;
  if (!list || !viewport) {
    return;
  }
  // Where the field sticks to the top, it goes there at once: half a phone is too little for a title and a list
  const container = list.offsetParent;
  if (container && getComputedStyle(container).position === 'sticky') {
    window.scrollBy({ top: container.getBoundingClientRect().top, behavior: 'instant' });
  }
  const updateRoom = () => {
    const viewportBottom = viewport.offsetTop + viewport.height;
    const room = Math.floor(viewportBottom - list.getBoundingClientRect().top);
    list.style.setProperty('--room', `${room}px`);
  };
  updateRoom();
  const listeners = new AbortController();
  viewport.addEventListener('resize', updateRoom, listeners);
  viewport.addEventListener('scroll', updateRoom, listeners);
  window.addEventListener('scroll', updateRoom, listeners);
  return () => listeners.abort();
};
