'use client';
import {
  type CSSProperties,
  type ReactNode,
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
import { FieldHelpText } from '@/common/components/field';
import { DROP_LOOK } from '@/common/constants/looks';
import { placeUnder } from '@/common/helpers/drop-place';
import { replayEarlyPress } from '@/common/helpers/early-press';
import { prefersReducedMotion } from '@/common/helpers/motion';
import type { ControlProps, DropLabels, PopupProps } from '@/common/types/components';
import '@/common/components/controls.css';

const GAP_BELOW = 6;
/** Over the control, the popup also stays clear of the control's name. */
const GAP_ABOVE = 36;

/** Inside the organizer's pages, whose colours it has. The library would put it at the end of the body. */
const findPortalContainer = () =>
  document.querySelector<HTMLElement>('.workspace') ?? document.body;

/** Around everything built with the library: our language, whatever the device speaks, and our colours. */
export const AriaProviders = ({ children }: { children: ReactNode }) => (
  <I18nProvider locale="en-IN">
    <UNSAFE_PortalProvider getContainer={findPortalContainer}>{children}</UNSAFE_PortalProvider>
  </I18nProvider>
);

/** It stands in the library's `Select` or `DialogTrigger`, which opens and closes it. */
export const DropPopup = ({
  buttonRef,
  title,
  alignEnd = false,
  className = '',
  children,
}: PopupProps) => {
  const [place, setPlace] = useState<{ isAbove: boolean; room?: number }>({
    isAbove: false,
  });
  // How much room it needs is only known when it is there
  const placePopup = useCallback(
    (popup: HTMLElement | null) => {
      if (popup) {
        setPlace(makeRoom(buttonRef.current!, popup));
      }
    },
    [buttonRef],
  );
  return (
    <Popover
      ref={placePopup}
      aria-label={title}
      data-over=""
      className={`drop ${className}`}
      placement={`${place.isAbove ? 'top' : 'bottom'} ${alignEnd ? 'end' : 'start'}`}
      offset={place.isAbove ? GAP_ABOVE : GAP_BELOW}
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

/** A sheet has its own place. */
const makeRoom = (control: HTMLElement, popup: HTMLElement) => {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const { scrollBy, isAbove, room } = placeUnder(control.getBoundingClientRect(), {
    neededHeight: popup.offsetHeight,
    windowHeight: window.innerHeight,
    scrollableHeight: scrollHeight - clientHeight - scrollTop,
  });
  // Asked of our styles, because the library's `position` is not the last one yet
  const isSheet = getComputedStyle(popup).getPropertyValue('--is-sheet') !== '';
  if (!isSheet) {
    window.scrollBy({
      top: scrollBy,
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }
  return { isAbove, room };
};

export const DropMenu = ({
  title,
  buttonContent,
  children,
  ...buttonProps
}: Omit<ButtonProps, 'children'> & {
  title: string;
  buttonContent: ReactNode;
  children(close: () => void): ReactNode;
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <AriaProviders>
      <DialogTrigger>
        <Button {...buttonProps} ref={buttonRef}>
          {buttonContent}
        </Button>
        <DropPopup buttonRef={buttonRef} title={title} alignEnd className="menu">
          <Dialog aria-label={title}>{({ close }) => children(close)}</Dialog>
        </DropPopup>
      </DialogTrigger>
    </AriaProviders>
  );
};

export const DropButton = ({
  id,
  buttonRef,
  look = DROP_LOOK.FIELD,
  icon,
  error,
  hint,
  valueText,
  placeholder = 'Choose',
  isActive,
  ...rest
}: ControlProps & Pick<ButtonProps, 'aria-labelledby' | 'isDisabled'>) => {
  useEffect(() => replayEarlyPress(buttonRef.current), [buttonRef]);
  return (
    <Button
      {...rest}
      ref={buttonRef}
      aria-describedby={hint || error ? `${id}-note` : undefined}
      data-set={isActive || undefined}
      data-wrong={error ? true : undefined}
      className={look === DROP_LOOK.PILL ? 'pill' : 'field drop-button'}
    >
      {icon}
      <span id={`${id}-shown`} className={`truncate ${valueText === null ? 'text-mute' : ''}`}>
        {valueText ?? placeholder}
      </span>
    </Button>
  );
};

export const labelClass = ({ hideLabel, look }: Pick<DropLabels, 'hideLabel' | 'look'>) =>
  hideLabel || look === DROP_LOOK.PILL ? 'sr-only' : 'mb-1.5 block font-semibold';

export const DropHelpText = ({
  id,
  hint,
  error,
}: { id: string } & Pick<DropLabels, 'hint' | 'error'>) =>
  (hint || error) && <FieldHelpText id={`${id}-note`} hint={hint} error={error} />;
