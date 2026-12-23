'use client';
import { type ComponentProps, type ReactNode, type RefObject, useRef, useState } from 'react';
import { Beneath } from '@/common/components/field';
import '@/common/components/controls.css';
import { placeUnder } from '@/common/helpers/drop-place';

export interface DropLabels {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  /** `pill` is a compact button for a row of filters. */
  look?: 'field' | 'pill';
  /** Says what a `pill` is about. A field has its label over it. */
  icon?: ReactNode;
}

/** Open or not, as the browser says: it also closes on Escape and on a press elsewhere. */
export function useDrop() {
  const [open, setOpen] = useState(false);
  return { open, onBeforeToggle: (event: { newState: string }) => setOpen(event.newState === 'open') };
}

/** Closes what the element stands in. The browser gives the keyboard back to the control. */
export const closeDrop = (within: Element) => within.closest<HTMLElement>('[popover]')?.hidePopover();

interface PopupProps {
  id: string;
  /** The `anchorName` of the button it opens at. */
  anchor: string;
  /** Said at the top of the sheet on a phone, where the button is far away. */
  title: string;
  /** In line with the right edge of its button. */
  atEnd?: boolean;
  popup?: RefObject<HTMLDivElement | null>;
  panel?: ComponentProps<'div'>;
  onBeforeToggle?(event: { newState: string }): void;
  /** It is on screen, so something in it can take the keyboard. */
  onShown?(): void;
  children: ReactNode;
}

/** What opens at a button: under it, and on a phone a sheet from below. */
export function DropPopup({ id, anchor, title, atEnd = false, popup, panel = {}, onBeforeToggle, onShown, children }: PopupProps) {
  const own = useRef<HTMLDivElement>(null);
  const opened = popup ?? own;
  return (
    <div
      ref={opened}
      id={id}
      popover="auto"
      className="drop"
      data-at-end={atEnd || undefined}
      style={{ positionAnchor: anchor }}
      onBeforeToggle={onBeforeToggle}
      onToggle={(event) => {
        if (event.newState !== 'open') return;
        if (opened.current) makeRoom(opened.current);
        onShown?.();
      }}
    >
      {/* On a phone the popup covers the page, so a press beside the sheet lands here and not on what is behind it */}
      <button type="button" tabIndex={-1} aria-label="Close" popoverTarget={id} popoverTargetAction="hide" className="drop-away" />
      <div {...panel} className={`drop-panel ${panel.className ?? ''}`}>
        <p aria-hidden className="drop-title">
          {title}
        </p>
        {children}
      </div>
    </div>
  );
}

/** Moves the page if the popup has too little room under its button. A sheet has its own place. */
function makeRoom(popup: HTMLElement) {
  popup.removeAttribute('data-above');
  const control = document.querySelector(`[popovertarget="${popup.id}"]:not(.drop-away)`)?.getBoundingClientRect();
  const panel = popup.querySelector<HTMLElement>('.drop-panel');
  if (!control || !panel) return;
  const { position, maxHeight } = getComputedStyle(panel);
  if (position === 'absolute') return;
  const hidden = [panel, ...panel.children].reduce((most, part) => Math.max(most, part.scrollHeight - part.clientHeight), 0);
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const { scroll, above } = placeUnder(control, { need: Math.min(panel.offsetHeight + hidden, Number.parseFloat(maxHeight) || Infinity), window: window.innerHeight, canScroll: scrollHeight - clientHeight - scrollTop });
  popup.toggleAttribute('data-above', above);
  window.scrollBy({ top: scroll, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

interface Props extends DropLabels {
  id: string;
  open: boolean;
  onBeforeToggle(event: { newState: string }): void;
  onShown(): void;
  /** What is chosen, in words. */
  shown: string | null;
  placeholder?: string;
  /** Marks a filter that is set. */
  set?: boolean;
  button: ComponentProps<'button'> & { ref: RefObject<HTMLButtonElement | null> };
  panel: ComponentProps<'div'>;
  popup: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/** A button that shows what is chosen, and what opens under it: a sheet from below on a phone. */
export function Drop({ id, label, hideLabel, hint, error, disabled, look = 'field', icon, open, onBeforeToggle, onShown, shown, placeholder = 'Choose', set, button, panel, popup, children }: Props) {
  const anchor = `--drop-${id.replaceAll(/[^\w-]/g, '')}`;
  return (
    <div className="min-w-0">
      <span id={`${id}-label`} className={hideLabel || look === 'pill' ? 'sr-only' : 'mb-1.5 block font-semibold'}>
        {label}
      </span>
      <button
        type="button"
        id={id}
        popoverTarget={`${id}-popup`}
        disabled={disabled}
        aria-expanded={open}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        data-set={set || undefined}
        data-wrong={error ? true : undefined}
        {...button}
        className={look === 'pill' ? 'pill' : 'field drop-button'}
        style={{ anchorName: anchor }}
      >
        {icon}
        <span id={`${id}-shown`} className={`truncate ${shown === null ? 'text-mute' : ''}`}>
          {shown ?? placeholder}
        </span>
      </button>
      {(error || hint) && (
        <Beneath id={`${id}-note`} hint={hint} error={error} />
      )}
      <DropPopup id={`${id}-popup`} anchor={anchor} title={label} popup={popup} panel={panel} onBeforeToggle={onBeforeToggle} onShown={onShown}>
        {open && children}
      </DropPopup>
    </div>
  );
}
