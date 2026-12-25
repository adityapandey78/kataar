'use client';
import Link from 'next/link';
import {
  type CSSProperties,
  type PointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Cross } from '@/common/components/icons';
import { Figure } from '@/common/components/moods';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { MOOD } from '@/common/constants/moods';
import { TOAST_TONE } from '@/common/constants/progress';
import {
  allToasts,
  bringBack,
  dismiss,
  handOver,
  onToasts,
  putAway,
  secondsFor,
  takeHandedOver,
  type Toast,
} from '@/common/helpers/toast';
import { useForget } from '@/common/hooks/use-answer';
import '@/common/components/messages.css';

const NONE: readonly Toast[] = [];
/** Less is a press. */
const SLOP = 8;
const SWIPED = 64;
/** Pixels in a millisecond: a flick is enough, however short. */
const FLICK = 0.11;
const LEAVE_MS = 160;
const TEAR_MS = 200;
const MOVE_MS = 320;
/** What lies above a slip and closes first. */
const ABOVE = 'dialog:modal, [popover]:popover-open, [data-over]';
/** As `--ease-in-out`. */
const EASE = 'cubic-bezier(0.77, 0, 0.175, 1)';

const onVisibility = (tell: () => void): (() => void) => {
  document.addEventListener('visibilitychange', tell);
  return () => document.removeEventListener('visibilitychange', tell);
};

/** Stands once in the root layout, before the page: it outlives the page, and comes first for the keyboard. */
export const Toasts = () => {
  const toasts = useSyncExternalStore(onToasts, allToasts, () => NONE);
  const top = toasts.find((one) => !one.away);
  // Taken off while nobody looks, so its time begins when somebody does
  const away = useSyncExternalStore(
    onVisibility,
    () => document.hidden,
    () => false,
  );
  const [said, setSaid] = useState<Toast | null>(null);
  const tornAtRef = useRef<DOMRect | null>(null);
  useEffect(() => {
    takeHandedOver();
    window.addEventListener('pagehide', handOver);
    return () => window.removeEventListener('pagehide', handOver);
  }, []);
  const spoken = said && <span key={`${said.id}-${said.turn}`}>{said.spoken ?? said.words}</span>;
  return (
    <>
      {/* Always there, or the first message is not read out. The key makes it a new one when the words are the same */}
      <output className="sr-only">{said?.tone !== TOAST_TONE.FAILED && spoken}</output>
      <div role="alert" className="sr-only">
        {said?.tone === TOAST_TONE.FAILED && spoken}
      </div>
      {toasts.length > 0 && !away && (
        <section className="toasts" aria-label="Message">
          {top ? (
            <Slip
              key={top.id}
              toast={top}
              more={toasts.length > 1}
              onShown={() => setSaid(top)}
              tornAtRef={tornAtRef}
            />
          ) : (
            <Stubs toasts={toasts} tornAtRef={tornAtRef} />
          )}
        </section>
      )}
    </>
  );
};

interface Drag {
  x: number;
  y: number;
  at: number;
  dx: number;
  dy: number;
  moving: boolean;
}

/** What is left of those that failed. Pressed, it gives the words back. */
const Stubs = ({
  toasts,
  tornAtRef,
}: {
  toasts: readonly Toast[];
  tornAtRef: RefObject<DOMRect | null>;
}) => {
  const stub = useRef<HTMLButtonElement>(null);
  const [{ words, mark = 'oops' }] = toasts as [Toast];
  // It goes from where it was torn off to its place at the edge
  useLayoutEffect(() => {
    const from = tornAtRef.current;
    tornAtRef.current = null;
    if (!from || !stub.current || isCalm()) {
      return;
    }
    const to = stub.current.getBoundingClientRect();
    const [x, y] = [from.x - to.x, from.y + from.height / 2 - to.y - to.height / 2];
    stub.current.animate(
      { transform: [`translate(${x}px, ${y}px)`, 'none'] },
      { duration: MOVE_MS, easing: EASE },
    );
  }, [tornAtRef]);
  return (
    <button
      ref={stub}
      type="button"
      className="toast-left"
      aria-label={
        toasts.length === 1 ? `${words}. Show` : `${toasts.length} things did not work. Show`
      }
      onClick={({ detail, currentTarget }) => {
        const place = currentTarget.parentElement;
        bringBack();
        // Pressed with the keyboard, which goes on in the slip and holds its time. After a mouse the time must run
        if (detail === 0) {
          requestAnimationFrame(() =>
            place?.querySelector<HTMLElement>('.toast-ways > *')?.focus(),
          );
        }
      }}
    >
      <Figure of={mark} />
      {toasts.length > 1 && <span className="figures">{toasts.length}</span>}
    </button>
  );
};

const Slip = ({
  toast,
  more,
  onShown,
  tornAtRef,
}: {
  toast: Toast;
  more: boolean;
  onShown(): void;
  tornAtRef: RefObject<DOMRect | null>;
}) => {
  const { turn, tone, words, way } = toast;
  const forget = useForget();
  const slip = useRef<HTMLDivElement>(null);
  const stub = useRef<HTMLSpanElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const cameFrom = useRef<EventTarget | null>(null);
  const drag = useRef<Drag | null>(null);

  /** The keyboard goes back to where it was before it came here. */
  const giveBack = () => {
    if (slip.current?.contains(document.activeElement) && cameFrom.current instanceof HTMLElement) {
      cameFrom.current.focus({ preventScroll: true });
    }
  };
  const leave = async (transform = 'translateY(var(--from))') => {
    giveBack();
    const leaving = slip.current?.animate(
      { transform, opacity: 0 },
      { duration: isCalm() ? 0 : LEAVE_MS, easing: 'ease-out', fill: 'forwards' },
    );
    await leaving?.finished.catch(() => undefined);
    dismiss(toast);
    // It is still here if it was written on meanwhile
    leaving?.cancel();
  };

  /** The words tear off, and the stub stays. */
  const tear = async () => {
    const torn = rest.current?.animate(
      { transform: 'translate(1.25rem, 0.5rem) rotate(3deg)', opacity: 0 },
      { duration: isCalm() ? 0 : TEAR_MS, easing: 'ease-in', fill: 'forwards' },
    );
    await torn?.finished.catch(() => undefined);
    tornAtRef.current = stub.current?.getBoundingClientRect() ?? null;
    putAway(toast);
    // It is still here if it was written on meanwhile
    torn?.cancel();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key !== KEYBOARD_KEY.ESCAPE ||
        event.defaultPrevented ||
        document.querySelector(ABOVE)
      ) {
        return;
      }
      giveBack();
      dismiss(toast);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (drag.current || event.button !== 0) {
      return;
    }
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      at: event.timeStamp,
      dx: 0,
      dy: 0,
      moving: false,
    };
    // The clock stands still under a finger, so a press on Undo in the last moment counts
    event.currentTarget.dataset.held = '';
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    if (!now || !event.isPrimary) {
      return;
    }
    const dx = event.clientX - now.x;
    const dy = event.clientY - now.y;
    if (!now.moving && Math.hypot(dx, dy) < SLOP) {
      return;
    }
    // Not before, or the buttons on it could never be pressed
    if (!now.moving) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    now.moving = true;
    const sideways = Math.abs(dx) > Math.abs(dy);
    // To either side, or back over the edge it came from. The other way it gives only a little
    now.dx = sideways ? dx : 0;
    const upAndDown = dy * edgeOf(event.currentTarget) > 0 ? dy : dy / 6;
    now.dy = sideways ? 0 : upAndDown;
    event.currentTarget.style.transform = `translate(${now.dx}px, ${now.dy}px)`;
  };
  const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary) {
      return;
    }
    const now = drag.current;
    drag.current = null;
    const paper = event.currentTarget;
    delete paper.dataset.held;
    if (!now?.moving) {
      return;
    }
    const far = Math.abs(now.dx || now.dy);
    const outwards = now.dx !== 0 || now.dy * edgeOf(paper) > 0;
    const enough = far > SWIPED || far / (event.timeStamp - now.at) > FLICK;
    if (event.type === 'pointerup' && outwards && enough) {
      void leave(`translate(${Math.sign(now.dx) * 120}%, ${Math.sign(now.dy) * 180}%)`);
    } else {
      paper.style.transform = '';
    }
  };

  return (
    <div
      ref={slip}
      className="toast"
      data-tone={tone}
      data-more={more || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      // Pressed near its edge and let go outside, the end would never be heard
      onPointerLeave={onPointerEnd}
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          cameFrom.current = event.relatedTarget;
        }
      }}
    >
      <span key={turn} ref={stub} aria-hidden className="toast-stub">
        <Sign toast={toast} />
      </span>
      <div ref={rest} className="toast-rest">
        <p className="toast-words">
          <span>{words}</span>
        </p>
        <span className="toast-ways">
          {typeof way?.go === 'string' && (
            <Link href={way.go} onClick={() => dismiss(toast)}>
              {way.words}
            </Link>
          )}
          {typeof way?.go === 'function' && (
            <button
              type="button"
              onClick={() => {
                giveBack();
                // Undo is a change too
                void Promise.resolve((way.go as (slip: Toast) => unknown)(toast)).finally(forget);
              }}
            >
              {way.words}
            </button>
          )}
          <button
            type="button"
            aria-label="Close this message"
            className="toast-close"
            onClick={() => void leave()}
          >
            <Cross className="size-4" />
          </button>
        </span>
        {/* This animation is the clock. It begins when the slip can be seen, and stands still when the style sheet says so */}
        <span
          key={`clock-${turn}`}
          aria-hidden
          className="toast-clock"
          style={{ '--lasts': `${secondsFor(toast)}s` } as CSSProperties}
          onAnimationStart={onShown}
          onAnimationEnd={() => void (tone === TOAST_TONE.FAILED ? tear() : leave())}
        />
      </div>
    </div>
  );
};

/** Which way is out: -1 at the top of the screen, 1 at the bottom. */
const edgeOf = (paper: HTMLElement) =>
  Math.sign(paper.getBoundingClientRect().top - innerHeight / 2);

const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const Sign = ({ toast: { tone, mark } }: { toast: Toast }) => {
  switch (tone) {
    case TOAST_TONE.DONE:
      return <Figure of={mark ?? MOOD.NOD} />;
    case TOAST_TONE.FAILED:
      return <Figure of={mark ?? MOOD.OOPS} />;
    case TOAST_TONE.BUSY:
      return <span className="spinner" />;
  }
};
