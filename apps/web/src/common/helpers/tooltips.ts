import { KEYBOARD_KEY, MOUSE } from '@/common/constants/keyboard';
import { placeNote } from '@/common/helpers/place-note';

const SHOW_AFTER_MS = 500;
/** Having read one name, a person reads the next without waiting. */
const WARM_MS = 300;
/** Time to cross from the button to the tooltip. */
const HIDE_AFTER_MS = 120;

/** `data-name` is the text; empty, it is the spoken name. `data-cut` shows a name whole that does not fit. A finger never sees it, so nothing may be said only here. */
export const startTooltips = (): (() => void) => {
  const tooltip = createTooltip();
  let pointedElement: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hide = () => {
    clearTimeout(timer);
    tooltip.hide();
  };

  const handlePointerOver = (event: PointerEvent) => {
    if (event.pointerType !== MOUSE) {
      return;
    }
    const element = findNamedElement(event);
    const isSameElement = element !== null && element === pointedElement;
    if (event.target === tooltip.note || (isSameElement && tooltip.isOpen())) {
      clearTimeout(timer);
      return;
    }
    if (isSameElement) {
      return;
    }
    pointedElement = element;
    clearTimeout(timer);
    if (!element) {
      timer = setTimeout(hide, HIDE_AFTER_MS);
      return;
    }
    const isWarm = tooltip.isWarm();
    timer = setTimeout(tooltip.show, isWarm ? 0 : SHOW_AFTER_MS, element, isWarm);
  };

  const handleFocus = (event: FocusEvent) => {
    hide();
    const element = findNamedElement(event);
    if (element?.matches(':focus-visible')) {
      tooltip.show(element, true);
    }
  };

  const handleScroll = () => {
    // One that is still waiting finds its place when it opens
    if (!tooltip.isOpen()) {
      return;
    }
    // The keyboard brings a button into view by scrolling, so its name has to come along
    if (tooltip.isOnFocusedElement()) {
      tooltip.moveAlong();
    } else {
      hide();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== KEYBOARD_KEY.ESCAPE || !tooltip.isOpen()) {
      return;
    }
    // The tooltip alone, and not the dialog it stands in
    event.preventDefault();
    event.stopPropagation();
    hide();
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  document.addEventListener('pointerover', handlePointerOver, { signal });
  document.addEventListener('pointerdown', hide, { signal, capture: true });
  document.addEventListener('focusin', handleFocus, { signal });
  document.addEventListener('focusout', hide, { signal });
  document.addEventListener('keydown', handleKeyDown, { signal, capture: true });
  document.addEventListener('scroll', handleScroll, { signal, capture: true, passive: true });
  document.documentElement.addEventListener('pointerleave', hide, { signal });
  return () => {
    listeners.abort();
    clearTimeout(timer);
    tooltip.note.remove();
  };
};

const createTooltip = () => {
  const note = document.createElement('div');
  note.className = 'note';
  note.popover = 'manual';
  // The button says it already
  note.ariaHidden = 'true';
  let namedElement: HTMLElement | null = null;
  let hiddenAt = -Infinity;

  const isOpen = () => note.matches(':popover-open');

  const hide = () => {
    if (isOpen()) {
      note.hidePopover();
      hiddenAt = performance.now();
    }
  };

  const show = (element: HTMLElement, isInstant: boolean) => {
    const name = readName(element);
    if (!name || !element.isConnected) {
      return;
    }
    hide();
    note.textContent = name;
    note.toggleAttribute('data-instant', isInstant);
    // Outside an open dialog the mouse could not reach it, and outside the organizer's pages it would have the store's colours
    (element.closest('dialog, .workspace') ?? document.body).append(note);
    note.showPopover();
    namedElement = element;
    placeNote(note, element);
  };

  return {
    note,
    isOpen,
    hide,
    show,
    isWarm: () => isOpen() || performance.now() - hiddenAt < WARM_MS,
    isOnFocusedElement: () => namedElement?.matches(':focus-visible') ?? false,
    moveAlong: () => namedElement && placeNote(note, namedElement),
  };
};

const findNamedElement = ({ target }: Event) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-name], [data-cut]') : null;

const readName = (element: HTMLElement): string | null => {
  if (element.dataset.cut === undefined) {
    return element.dataset.name || element.ariaLabel;
  }
  const isCut =
    element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
  return isCut ? element.textContent : null;
};
