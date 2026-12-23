'use client';
import { type ComponentProps, type ReactNode, type RefObject, useState } from 'react';
import '@/common/components/controls.css';

export interface DropLabels {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  /** `pill` is a compact button for a row of filters. */
  look?: 'field' | 'pill';
}

/** Open or not, as the browser says: it also closes on Escape and on a press elsewhere. */
export function useDrop() {
  const [open, setOpen] = useState(false);
  return { open, onBeforeToggle: (event: { newState: string }) => setOpen(event.newState === 'open') };
}

/** Closes what the element stands in. The browser gives the keyboard back to the control. */
export const closeDrop = (within: Element) => within.closest<HTMLElement>('[popover]')?.hidePopover();

interface Props extends DropLabels {
  id: string;
  open: boolean;
  onBeforeToggle(event: { newState: string }): void;
  /** It is on screen, so something in it can take the keyboard. */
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
export function Drop({ id, label, hideLabel, hint, error, disabled, look = 'field', open, onBeforeToggle, onShown, shown, placeholder = 'Choose', set, button, panel, popup, children }: Props) {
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
        <span id={`${id}-shown`} className={`truncate ${shown === null ? 'text-mute' : ''}`}>
          {shown ?? placeholder}
        </span>
      </button>
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-[0.9375rem] leading-snug ${error ? 'font-medium text-alert' : 'text-mute'}`}>
          {error ?? hint}
        </p>
      )}
      <div
        ref={popup}
        id={`${id}-popup`}
        popover="auto"
        className="drop"
        style={{ positionAnchor: anchor }}
        onBeforeToggle={onBeforeToggle}
        onToggle={(event) => event.newState === 'open' && onShown()}
      >
        {/* On a phone the popup covers the page, so a press beside the sheet lands here and not on what is behind it */}
        <button type="button" tabIndex={-1} aria-label="Close" popoverTarget={`${id}-popup`} popoverTargetAction="hide" className="drop-away" />
        <div {...panel} className={`drop-panel ${panel.className ?? ''}`}>
          <p aria-hidden className="drop-title">
            {label}
          </p>
          {open && children}
        </div>
      </div>
    </div>
  );
}
