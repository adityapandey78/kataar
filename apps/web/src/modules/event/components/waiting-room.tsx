'use client';

import { useEffect, useRef } from 'react';
import { ADMISSION_MS } from '@kataar/shared';
import { Button, ButtonLink } from '@/common/components/button';
import { Clock, Ticket } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { formatCount, formatCountdown, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-words';
import { secondsUntil } from '@/common/hooks/use-server-time';
import {
  BigDigits,
  BigWords,
  Countdown,
  Moment,
  type MomentProps,
} from '@/modules/event/components/moment';
import { LAST_MINUTE } from '@/modules/event/components/turn-time';
import { QUEUE_SCENE, ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { nextTicketsWords, opensInWords } from '@/modules/event/helpers/batches';
import type { BuyerRoom, EventScreenProps } from '@/modules/event/types';

type Props = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'going' | 'error'
> & { room: BuyerRoom; soldOut: boolean };

const TURN = plural(ADMISSION_MS / 60_000, 'minute');
const RECONNECTING =
  'The waiting room does not answer at the moment. This page keeps trying by itself. If you have joined, your place is kept.';

/** From joining to one's turn, one moment after the other. */
export const WaitingRoom = (props: Props) => {
  const { event, room, error } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const mayJoin =
    (room.step.name === ROOM_STEP.OUTSIDE || room.step.name === ROOM_STEP.OVER) && !error?.hasMost;
  const couldJoin = useRef(mayJoin);
  useEffect(() => {
    // The button went away with the press, and the keyboard with it. At any other step it stays where it is.
    if (couldJoin.current && !mayJoin && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
    couldJoin.current = mayJoin;
  }, [mayJoin]);
  const moment = momentOf(props);
  return (
    <Moment
      ref={heading}
      seed={event.id}
      error={error}
      {...moment}
      words={room.reconnecting ? RECONNECTING : moment.words}
    />
  );
};

const momentOf = (props: Props): MomentProps => {
  const { event, opensAt, now, room, going, soldOut, error } = props;
  const { step } = room;
  if (error?.hasMost) {
    return {
      title: 'You have your tickets',
      figure: <BigWords>You are going</BigWords>,
      under: 'No need to wait again',
      scene: QUEUE_SCENE.OPEN,
      joined: true,
      words: 'Your entry codes are in My tickets.',
      action: (
        <ButtonLink href="/tickets" tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
          <Ticket />
          My tickets
        </ButtonLink>
      ),
    };
  }
  switch (step.name) {
    case ROOM_STEP.ASKING:
      if (opensAt !== null) {
        return beforeOpening(props, opensAt);
      }
      return {
        title: 'Waiting room',
        figure: <BigWords>One moment</BigWords>,
        under: 'Looking for your place',
        scene: QUEUE_SCENE.QUEUE,
        words: '',
      };
    case ROOM_STEP.OUTSIDE:
      if (opensAt !== null) {
        return {
          ...beforeOpening(props, opensAt),
          action: <Join {...props}>Join the waiting room</Join>,
        };
      }
      if (step.soldOut) {
        return {
          title: 'Every ticket is taken right now',
          figure: <BigWords>Sold out</BigWords>,
          under: 'Tickets can still come back',
          scene: QUEUE_SCENE.QUEUE,
          soldOut: true,
          words: `They come back when someone does not pay, and go to whoever is next in line. If you join, you start at the end.${moreLater(event)}`,
          action: <Join {...props}>Join the line</Join>,
        };
      }
      return {
        title: 'Sales are open',
        figure: <BigWords>Join the line</BigWords>,
        under: 'You go in when it is your turn',
        scene: QUEUE_SCENE.QUEUE,
        // This device only knows of a place that was taken on it
        words: `You start at the end, and when it is your turn you have ${TURN} to choose. Joined on another device already? Join here too: it is the same place.`,
        action: <Join {...props}>Join the line</Join>,
      };
    case ROOM_STEP.LOBBY:
      return {
        title: 'You are in the draw',
        figure:
          opensAt === null ? <BigWords>Any moment</BigWords> : <Countdown to={opensAt} now={now} />,
        under: opensAt === null ? 'Sales are about to open' : opensInWords(event, opensAt),
        scene: QUEUE_SCENE.CROWD,
        joined: true,
        words:
          'Then everyone here gets a random place in line, and this page shows yours. You can close it and come back, on another device too: your account stays in the draw.',
        news: 'You are in the draw. Your place in line is shown when sales open.',
      };
    case ROOM_STEP.DRAWING:
      return {
        title: 'Sales are open',
        figure: <BigWords>Drawing places</BigWords>,
        under: 'This takes a moment',
        scene: QUEUE_SCENE.QUEUE,
        joined: true,
        words: 'Everyone who was here by the opening gets a random place in line.',
        news: 'Sales are open. Your place in line is being drawn.',
      };
    case ROOM_STEP.IN_QUEUE:
      return {
        title: `You are number ${formatCount(step.number)}`,
        figure:
          step.ahead > 0 ? (
            <BigDigits widest={formatCount(step.number)}>{formatCount(step.ahead)}</BigDigits>
          ) : (
            <BigWords>You are next</BigWords>
          ),
        under: (
          <>
            {step.ahead > 0 && <span>ahead of you</span>}
            <span className="text-mute">{waitWords(step.minutes)}</span>
          </>
        ),
        scene: QUEUE_SCENE.QUEUE,
        ahead: step.ahead,
        joined: true,
        words: `When it is your turn, this page lets you in by itself, and you have ${TURN} to choose. You can look at something else: the name of this tab tells you when, and your turn waits for you. Tickets keep selling meanwhile.`,
        news: `You are number ${formatCount(step.number)} in line`,
      };
    case ROOM_STEP.CALLED:
      return {
        title: 'Your wait is over',
        figure: <BigWords>Your turn</BigWords>,
        under: 'You are being let in',
        scene: QUEUE_SCENE.QUEUE,
        ahead: 0,
        joined: true,
        words:
          'If this takes a moment, everyone inside is still choosing. You are among the next to go in.',
        call: 'It is your turn. You are being let in.',
      };
    case ROOM_STEP.INSIDE: {
      const left = secondsUntil(step.until, now);
      const last = left <= LAST_MINUTE;
      return {
        title: last ? 'Last minute to choose' : 'It is your turn',
        figure: (
          <BigDigits timer urgent={last}>
            {formatCountdown(left)}
          </BigDigits>
        ),
        under: 'to choose',
        scene: QUEUE_SCENE.OPEN,
        joined: true,
        soldOut,
        words: soldOut
          ? 'Every place is taken right now. When someone does not pay, their places come back here by themselves.'
          : `One order, of up to ${plural(event.maxTicketsPerHold, 'ticket')}. Once they are held, you get separate time to pay.`,
        // Without the minutes: after a reload there are fewer than there were
        call: last ? 'One minute left to choose' : 'It is your turn. Choose your places now.',
      };
    }
    case ROOM_STEP.OVER:
      if (going) {
        return {
          title: 'You have your tickets',
          figure: <BigWords>You are going</BigWords>,
          under: 'Want more tickets? Join again',
          scene: QUEUE_SCENE.OPEN,
          joined: true,
          words: `${linesInWords(going.lines)}. If you join again, you start at the end of the line.`,
          news: 'You have your tickets',
          action: (
            <div className="flex flex-wrap gap-3.5">
              <ButtonLink href={going.href} tone={BUTTON_TONE.PRIMARY} className="max-lg:grow">
                <Ticket />
                Show ticket
              </ButtonLink>
              <Join {...props} tone={BUTTON_TONE.PLAIN} className="max-lg:grow">
                Join again
              </Join>
            </div>
          ),
        };
      }
      return {
        title: 'Thank you for waiting',
        figure: <BigWords>Your turn is over</BigWords>,
        under: 'Want more tickets? Join again',
        scene: QUEUE_SCENE.QUEUE,
        words: `A turn ends after ${TURN}, or once you have bought. If you join again, you start at the end of the line. What you bought is in My tickets.`,
        news: 'Your turn is over',
        action: <Join {...props}>Join again</Join>,
      };
    case ROOM_STEP.SOLD_OUT:
      return {
        title: 'Every ticket is taken right now',
        figure: <BigWords>Sold out</BigWords>,
        under: `You stay number ${formatCount(step.number)}`,
        scene: QUEUE_SCENE.QUEUE,
        ahead: step.ahead,
        joined: true,
        soldOut: true,
        words: `Tickets come back when someone does not pay. The line then moves on, and this page moves with it.${moreLater(event)}`,
        news: 'Sold out for now. You keep your place in line.',
      };
  }
};

/** All tickets of a batch can be taken while the event has more. */
const moreLater = (event: Props['event']) =>
  event.nextTicketsAt ? ` ${opensInWords(event, event.nextTicketsAt)}, with a new draw.` : '';

const beforeOpening = ({ event, now, signedOut }: Props, opensAt: string): MomentProps => {
  return {
    title: opensInWords(event, opensAt),
    icon: <Clock className="size-6" />,
    figure: <Countdown to={opensAt} now={now} />,
    under: 'left to join the draw',
    scene: QUEUE_SCENE.CROWD,
    words: `${nextTicketsWords(event, opensAt, now)}Everyone who joins by then gets a random place in line. Coming first or refreshing gains nothing.${signedOut ? ' Sign in to join: it is one place for each account.' : ''}`,
  };
};

const Join = ({
  signedOut,
  signInHref,
  room,
  tone = BUTTON_TONE.PRIMARY,
  className = 'max-lg:w-full',
  children,
}: Props & {
  tone?: typeof BUTTON_TONE.PRIMARY | typeof BUTTON_TONE.PLAIN;
  className?: string;
  children: string;
}) => {
  if (signedOut) {
    return (
      <ButtonLink href={signInHref} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
        Sign in to join
      </ButtonLink>
    );
  }
  return (
    <Button tone={tone} busy={room.joining} onClick={room.onJoin} className={className}>
      {children}
    </Button>
  );
};

/** Nobody plans by a guess of more than an hour, so it does not pretend to know better. */
const waitWords = (minutes: number | null): string => {
  if (minutes === null) {
    return 'Working out the wait';
  }
  if (minutes > 60) {
    return 'More than an hour';
  }
  return minutes <= 1 ? 'About a minute' : `About ${plural(minutes, 'minute')}`;
};
