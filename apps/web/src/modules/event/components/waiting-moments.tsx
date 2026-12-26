import { ADMISSION_MS, MINUTE_MS } from '@kataar/shared';
import { Button, ButtonLink } from '@/common/components/button';
import { Clock, Ticket } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { LAST_MINUTE_SECONDS } from '@/common/constants/time';
import { formatCount, formatCountdown, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { secondsUntil } from '@/common/hooks/use-server-time';
import { BigDigits, BigWords, Countdown } from '@/modules/event/components/waiting-stage';
import { QUEUE_SCENE, ROOM_STEP } from '@/modules/event/constants/waiting-room';
import { describeNextTickets, formatOpening } from '@/modules/event/helpers/batches';
import type { WaitingMoment, WaitingRoomProps } from '@/modules/event/types/components';
import type { EventScreenProps } from '@/modules/event/types/event';

const TURN_LENGTH = plural(ADMISSION_MS / MINUTE_MS, 'minute');

export const describeMoment = (props: WaitingRoomProps): WaitingMoment => {
  const { opensAt, ownedTickets, error } = props;
  const { step } = props.room;
  if (error?.hasReachedPersonLimit) {
    return personLimitMoment;
  }
  switch (step.name) {
    case ROOM_STEP.ASKING:
      return opensAt === null ? lookingMoment : beforeOpening(props, opensAt);
    case ROOM_STEP.OUTSIDE:
      return outside(props, step.soldOut);
    case ROOM_STEP.LOBBY:
      return inTheDraw(props);
    case ROOM_STEP.DRAWING:
      return drawingMoment;
    case ROOM_STEP.IN_QUEUE:
      return inQueue(step);
    case ROOM_STEP.CALLED:
      return calledMoment;
    case ROOM_STEP.INSIDE:
      return inside(props, step.until);
    case ROOM_STEP.OVER:
      return ownedTickets ? turnOverWithTickets(props, ownedTickets) : turnOver(props);
    case ROOM_STEP.SOLD_OUT:
      return soldOutInQueue(props, step);
  }
};

const personLimitMoment: WaitingMoment = {
  title: 'You have your tickets',
  figure: <BigWords>You are going</BigWords>,
  caption: 'No need to wait again',
  scene: QUEUE_SCENE.OPEN,
  hasJoined: true,
  explanation: 'Your entry codes are in My tickets.',
  action: (
    <ButtonLink href={ROUTE.MY_TICKETS} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
      <Ticket />
      My tickets
    </ButtonLink>
  ),
};

const lookingMoment: WaitingMoment = {
  title: 'Waiting room',
  figure: <BigWords>One moment</BigWords>,
  caption: 'Looking for your place',
  scene: QUEUE_SCENE.QUEUE,
  explanation: '',
};

const beforeOpening = (
  { event, now, signedOut }: WaitingRoomProps,
  opensAt: string,
): WaitingMoment => ({
  title: formatOpening(event, opensAt),
  icon: <Clock className="size-6" />,
  figure: <Countdown to={opensAt} now={now} />,
  caption: 'left to join the draw',
  scene: QUEUE_SCENE.CROWD,
  explanation: `${describeNextTickets(event, opensAt, now)}Everyone who joins by then gets a random place in the queue. Coming first or refreshing gains nothing.${signedOut ? ' Sign in to join: it is one place for each account.' : ''}`,
});

const outside = (props: WaitingRoomProps, isSoldOut: boolean): WaitingMoment => {
  const { event, opensAt } = props;
  if (opensAt !== null) {
    return {
      ...beforeOpening(props, opensAt),
      action: <JoinButton {...props}>Join the waiting room</JoinButton>,
    };
  }
  if (isSoldOut) {
    return {
      title: 'Every ticket is taken right now',
      figure: <BigWords>Sold out</BigWords>,
      caption: 'Tickets can still come back',
      scene: QUEUE_SCENE.QUEUE,
      isSoldOut: true,
      explanation: `They come back when someone does not pay, and go to whoever is next in the queue. If you join, you start at the end.${describeNextDraw(event)}`,
      action: <JoinButton {...props}>Join the queue</JoinButton>,
    };
  }
  return {
    title: 'Sales are open',
    figure: <BigWords>Join the queue</BigWords>,
    caption: 'You go in when it is your turn',
    scene: QUEUE_SCENE.QUEUE,
    // This device only knows of a place that was taken on it
    explanation: `You start at the end, and when it is your turn you have ${TURN_LENGTH} to choose. Joined on another device already? Join here too: it is the same place.`,
    action: <JoinButton {...props}>Join the queue</JoinButton>,
  };
};

const inTheDraw = ({ event, opensAt, now }: WaitingRoomProps): WaitingMoment => ({
  title: 'You are in the draw',
  figure: opensAt === null ? <BigWords>Any moment</BigWords> : <Countdown to={opensAt} now={now} />,
  caption: opensAt === null ? 'Sales are about to open' : formatOpening(event, opensAt),
  scene: QUEUE_SCENE.CROWD,
  hasJoined: true,
  explanation:
    'Then everyone here gets a random place in the queue, and this page shows yours. You can close it and come back, on another device too: your account stays in the draw.',
  politeAnnouncement: 'You are in the draw. Your place in the queue is shown when sales open.',
});

const drawingMoment: WaitingMoment = {
  title: 'Sales are open',
  figure: <BigWords>Drawing places</BigWords>,
  caption: 'This takes a moment',
  scene: QUEUE_SCENE.QUEUE,
  hasJoined: true,
  explanation: 'Everyone who was here by the opening gets a random place in the queue.',
  politeAnnouncement: 'Sales are open. Your place in the queue is being drawn.',
};

const inQueue = ({
  number,
  ahead,
  minutes,
}: {
  number: number;
  ahead: number;
  minutes: number | null;
}): WaitingMoment => ({
  title: `You are number ${formatCount(number)}`,
  figure:
    ahead > 0 ? (
      <BigDigits widest={formatCount(number)}>{formatCount(ahead)}</BigDigits>
    ) : (
      <BigWords>You are next</BigWords>
    ),
  caption: (
    <>
      {ahead > 0 && <span>ahead of you</span>}
      <span className="text-mute">{formatWait(minutes)}</span>
    </>
  ),
  scene: QUEUE_SCENE.QUEUE,
  ahead,
  hasJoined: true,
  explanation: `When it is your turn, this page lets you in by itself, and you have ${TURN_LENGTH} to choose. You can look at something else: the name of this tab tells you when, and your turn waits for you. Tickets keep selling meanwhile.`,
  politeAnnouncement: `You are number ${formatCount(number)} in the queue`,
});

/** Nobody plans by a guess of more than an hour, so it does not pretend to know better. */
const formatWait = (minutes: number | null): string => {
  if (minutes === null) {
    return 'Working out the wait';
  }
  if (minutes > 60) {
    return 'More than an hour';
  }
  return minutes <= 1 ? 'About a minute' : `About ${plural(minutes, 'minute')}`;
};

const calledMoment: WaitingMoment = {
  title: 'Your wait is over',
  figure: <BigWords>Your turn</BigWords>,
  caption: 'You are being let in',
  scene: QUEUE_SCENE.QUEUE,
  ahead: 0,
  hasJoined: true,
  explanation:
    'If this takes a moment, everyone inside is still choosing. You are among the next to go in.',
  urgentAnnouncement: 'It is your turn. You are being let in.',
};

const inside = ({ event, now, isSoldOut }: WaitingRoomProps, until: string): WaitingMoment => {
  const secondsLeft = secondsUntil(until, now);
  const isLastMinute = secondsLeft <= LAST_MINUTE_SECONDS;
  return {
    title: isLastMinute ? 'Last minute to choose' : 'It is your turn',
    figure: (
      <BigDigits isTimer isUrgent={isLastMinute}>
        {formatCountdown(secondsLeft)}
      </BigDigits>
    ),
    caption: 'to choose',
    scene: QUEUE_SCENE.OPEN,
    hasJoined: true,
    isSoldOut,
    explanation: isSoldOut
      ? 'Every place is taken right now. When someone does not pay, their places come back here by themselves.'
      : `One order, of up to ${plural(event.maxTicketsPerHold, 'ticket')}. Once they are held, you get separate time to pay.`,
    // Without the minutes: after a reload there are fewer than there were
    urgentAnnouncement: isLastMinute
      ? 'One minute left to choose'
      : 'It is your turn. Choose your places now.',
  };
};

const turnOverWithTickets = (
  props: WaitingRoomProps,
  { lines, href }: NonNullable<EventScreenProps['ownedTickets']>,
): WaitingMoment => ({
  title: 'You have your tickets',
  figure: <BigWords>You are going</BigWords>,
  caption: 'Want more tickets? Join again',
  scene: QUEUE_SCENE.OPEN,
  hasJoined: true,
  explanation: `${linesInWords(lines)}. If you join again, you start at the end of the queue.`,
  politeAnnouncement: 'You have your tickets',
  action: (
    <div className="flex flex-wrap gap-3.5">
      <ButtonLink href={href} tone={BUTTON_TONE.PRIMARY} className="max-lg:grow">
        <Ticket />
        Show ticket
      </ButtonLink>
      <JoinButton {...props} tone={BUTTON_TONE.PLAIN} className="max-lg:grow">
        Join again
      </JoinButton>
    </div>
  ),
});

const turnOver = (props: WaitingRoomProps): WaitingMoment => ({
  title: 'Thank you for waiting',
  figure: <BigWords>Your turn is over</BigWords>,
  caption: 'Want more tickets? Join again',
  scene: QUEUE_SCENE.QUEUE,
  explanation: `A turn ends after ${TURN_LENGTH}, or once you have bought. If you join again, you start at the end of the queue. What you bought is in My tickets.`,
  politeAnnouncement: 'Your turn is over',
  action: <JoinButton {...props}>Join again</JoinButton>,
});

const soldOutInQueue = (
  { event }: WaitingRoomProps,
  { number, ahead }: { number: number; ahead: number },
): WaitingMoment => ({
  title: 'Every ticket is taken right now',
  figure: <BigWords>Sold out</BigWords>,
  caption: `You stay number ${formatCount(number)}`,
  scene: QUEUE_SCENE.QUEUE,
  ahead,
  hasJoined: true,
  isSoldOut: true,
  explanation: `Tickets come back when someone does not pay. The queue then moves on, and this page moves with it.${describeNextDraw(event)}`,
  politeAnnouncement: 'Sold out for now. You keep your place in the queue.',
});

/** All tickets of a batch can be taken while the event has more. */
const describeNextDraw = (event: WaitingRoomProps['event']) =>
  event.nextTicketsAt ? ` ${formatOpening(event, event.nextTicketsAt)}, with a new draw.` : '';

const JoinButton = ({
  signedOut,
  signInHref,
  room,
  tone = BUTTON_TONE.PRIMARY,
  className = 'max-lg:w-full',
  children,
}: WaitingRoomProps & {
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
    <Button tone={tone} busy={room.isJoining} onClick={room.onJoin} className={className}>
      {children}
    </Button>
  );
};
