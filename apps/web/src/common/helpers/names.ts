import { KEYBOARD_KEY, MOUSE } from '@/common/constants/keyboard';
import { placeNote } from '@/common/helpers/place-note';

/**
 * Shows the name of a button that is only a picture, when the mouse rests on it or the keyboard arrives. One note serves the whole page.
 * `data-name` asks for it and is the text; empty, it is the spoken name. `data-cut` shows a name whole that does not fit.
 * A finger never sees it, so nothing may be said only here.
 */
const REST_MS = 500;
/** Having read one name, a person reads the next without waiting. */
const WARM_MS = 300;
/** Time to cross from the button to the note. */
const GRACE_MS = 120;

export const watchNames = (): (() => void) => {
  const note = document.createElement('div');
  note.className = 'note';
  note.popover = 'manual';
  // The button says it already
  note.ariaHidden = 'true';
  let pointed: HTMLElement | null = null;
  let named: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hiddenAt = -Infinity;
  const isOpen = () => note.matches(':popover-open');

  const hide = () => {
    clearTimeout(timer);
    if (!isOpen()) {
      return;
    }
    note.hidePopover();
    hiddenAt = performance.now();
  };
  const show = (thing: HTMLElement, instant: boolean) => {
    const name = nameOf(thing);
    if (!name || !thing.isConnected) {
      return;
    }
    hide();
    note.textContent = name;
    note.toggleAttribute('data-instant', instant);
    // Outside an open dialog the mouse could not reach it, and outside the organizer's pages it would have the store's colours
    (thing.closest('dialog, .workspace') ?? document.body).append(note);
    note.showPopover();
    named = thing;
    placeNote(note, thing);
  };

  const over = (event: PointerEvent) => {
    if (event.pointerType !== MOUSE) {
      return;
    }
    if (event.target === note) {
      return clearTimeout(timer);
    }
    const thing = thingAt(event);
    if (thing && thing === pointed) {
      return isOpen() ? clearTimeout(timer) : undefined;
    }
    pointed = thing;
    clearTimeout(timer);
    if (!thing) {
      timer = setTimeout(hide, GRACE_MS);
      return;
    }
    const warm = isOpen() || performance.now() - hiddenAt < WARM_MS;
    timer = setTimeout(show, warm ? 0 : REST_MS, thing, warm);
  };
  const focus = (event: FocusEvent) => {
    hide();
    const thing = thingAt(event);
    if (thing?.matches(':focus-visible')) {
      show(thing, true);
    }
  };
  const scrolled = () => {
    // One that is still waiting finds its place when it opens
    if (!named || !isOpen()) {
      return;
    }
    // The keyboard brings a button into view by scrolling, so its name has to come along
    if (named.matches(':focus-visible')) {
      placeNote(note, named);
    } else {
      hide();
    }
  };
  const key = (event: KeyboardEvent) => {
    if (event.key !== KEYBOARD_KEY.ESCAPE || !isOpen()) {
      return;
    }
    // The note alone, and not the dialog it stands in
    event.preventDefault();
    event.stopPropagation();
    hide();
  };

  const stop = new AbortController();
  const { signal } = stop;
  document.addEventListener('pointerover', over, { signal });
  document.addEventListener('pointerdown', hide, { signal, capture: true });
  document.addEventListener('focusin', focus, { signal });
  document.addEventListener('focusout', hide, { signal });
  document.addEventListener('keydown', key, { signal, capture: true });
  document.addEventListener('scroll', scrolled, { signal, capture: true, passive: true });
  document.documentElement.addEventListener('pointerleave', hide, { signal });
  return () => {
    stop.abort();
    clearTimeout(timer);
    note.remove();
  };
};

const thingAt = ({ target }: Event) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-name], [data-cut]') : null;

const nameOf = (thing: HTMLElement): string | null => {
  if (thing.dataset.cut === undefined) {
    return thing.dataset.name || thing.ariaLabel;
  }
  const isCut = thing.scrollWidth > thing.clientWidth || thing.scrollHeight > thing.clientHeight;
  return isCut ? thing.textContent : null;
};
