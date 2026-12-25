'use client';
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Button, type ButtonProps } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { I18nProvider } from 'react-aria-components/I18nProvider';
import { Popover } from 'react-aria-components/Popover';
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider';
import { Beneath } from '@/common/components/field';
import { DROP_LOOK, type DropLook } from '@/common/constants/looks';
import { placeUnder } from '@/common/helpers/drop-place';
import { answerPress } from '@/common/helpers/early-press';
import '@/common/components/controls.css';

/** Between a control and what opens at it. */
const GAP = 6;
/** Over the control, it also stays clear of the control's name. */
const GAP_ABOVE = 36;

export interface DropLabels {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  /** `pill` is a compact button for a row of filters. */
  look?: DropLook;
  /** Says what a `pill` is about. A field has its label over it. */
  icon?: ReactNode;
}

/** Inside the organizer's pages, whose colours it has. The library would put it at the end of the body. */
const container = () => document.querySelector<HTMLElement>('.workspace') ?? document.body;

/** Around everything built with the library: our language, whatever the device speaks, and our colours. */
export const Ours = ({ children }: { children: ReactNode }) => (
  <I18nProvider locale="en-IN">
    <UNSAFE_PortalProvider getContainer={container}>{children}</UNSAFE_PortalProvider>
  </I18nProvider>
);

interface PopupProps {
  /** The control it opens at. */
  button: RefObject<HTMLButtonElement | null>;
  /** Said at the top of the sheet on a phone, where the control is far away. */
  title: string;
  /** In line with the right edge of its control. */
  atEnd?: boolean;
  className?: string;
  children: ReactNode;
}

/** What opens at a control: under it, and on a phone a sheet from below. It stands in the library's `Select` or `DialogTrigger`, which opens and closes it. */
export const DropPopup = ({
  button,
  title,
  atEnd = false,
  className = '',
  children,
}: PopupProps) => {
  const [place, setPlace] = useState<{ above: boolean; room?: number }>({ above: false });
  // How much room it needs is only known when it is there
  const shown = useCallback(
    (popup: HTMLElement | null) => {
      if (popup) {
        setPlace(makeRoom(button.current!, popup));
      }
    },
    [button],
  );
  return (
    <Popover
      ref={shown}
      aria-label={title}
      data-over=""
      className={`drop ${className}`}
      placement={`${place.above ? 'top' : 'bottom'} ${atEnd ? 'end' : 'start'}`}
      offset={place.above ? GAP_ABOVE : GAP}
      shouldFlip={false}
      style={{ '--room': place.room && `${place.room}px` } as CSSProperties}
    >
      <p aria-hidden className="drop-title">
        {title}
      </p>
      {children}
    </Popover>
  );
};

/** Moves the page if the popup has too little room under its control. A sheet has its own place. */
const makeRoom = (control: HTMLElement, popup: HTMLElement) => {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const { scroll, ...place } = placeUnder(control.getBoundingClientRect(), {
    need: popup.offsetHeight,
    window: window.innerHeight,
    canScroll: scrollHeight - clientHeight - scrollTop,
  });
  // Asked of our styles, because the library's `position` is not the last one yet
  const isSheet = getComputedStyle(popup).getPropertyValue('--is-sheet') !== '';
  if (!isSheet) {
    window.scrollBy({
      top: scroll,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  return place;
};

/** A button, and what opens at it that is not a list. The children are given what closes it. */
export const DropMenu = ({
  title,
  face,
  children,
  ...look
}: Omit<ButtonProps, 'children'> & {
  title: string;
  face: ReactNode;
  children(close: () => void): ReactNode;
}) => {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Ours>
      <DialogTrigger>
        <Button {...look} ref={button}>
          {face}
        </Button>
        <DropPopup button={button} title={title} atEnd className="menu">
          <Dialog aria-label={title}>{({ close }) => children(close)}</Dialog>
        </DropPopup>
      </DialogTrigger>
    </Ours>
  );
};

interface ControlProps extends Pick<DropLabels, 'look' | 'icon' | 'error' | 'hint'> {
  id: string;
  button: RefObject<HTMLButtonElement | null>;
  /** What is chosen, in words. */
  shown: string | null;
  placeholder?: string;
  /** Marks a filter that is set. */
  set?: boolean;
}

/** A button that shows what is chosen. */
export const DropButton = ({
  id,
  button,
  look = DROP_LOOK.FIELD,
  icon,
  error,
  hint,
  shown,
  placeholder = 'Choose',
  set,
  ...rest
}: ControlProps & Pick<ButtonProps, 'aria-labelledby' | 'isDisabled'>) => {
  useEffect(() => answerPress(button.current), [button]);
  return (
    <Button
      {...rest}
      ref={button}
      aria-describedby={hint || error ? `${id}-note` : undefined}
      data-set={set || undefined}
      data-wrong={error ? true : undefined}
      className={look === DROP_LOOK.PILL ? 'pill' : 'field drop-button'}
    >
      {icon}
      <span id={`${id}-shown`} className={`truncate ${shown === null ? 'text-mute' : ''}`}>
        {shown ?? placeholder}
      </span>
    </Button>
  );
};

export const labelClass = ({ hideLabel, look }: Pick<DropLabels, 'hideLabel' | 'look'>) =>
  hideLabel || look === DROP_LOOK.PILL ? 'sr-only' : 'mb-1.5 block font-semibold';

export const DropNote = ({
  id,
  hint,
  error,
}: { id: string } & Pick<DropLabels, 'hint' | 'error'>) =>
  (hint || error) && <Beneath id={`${id}-note`} hint={hint} error={error} />;
