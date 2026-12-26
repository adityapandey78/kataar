import { Button, ButtonLink } from '@/common/components/button';
import { Clock } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { BigWords, Countdown, WaitingStage } from '@/modules/event/components/waiting-stage';
import { QUEUE_SCENE } from '@/modules/event/constants/waiting-room';
import { describeNextTickets, formatOpening } from '@/modules/event/helpers/batches';
import type { OpeningProps, WaitingMoment } from '@/modules/event/types/components';

/** Before sales open, for an event without a waiting room. It stays in its place afterwards, so that the seats do not move just when people reach for them. */
export const Opening = (props: OpeningProps) => (
  <WaitingStage seed={props.event.id} error={props.error} {...describeMoment(props)} />
);

const describeMoment = (props: OpeningProps): WaitingMoment => {
  if (props.opensAt !== null) {
    return beforeOpening(props, props.opensAt);
  }
  return props.isSoldOut ? soldOutMoment : onSale(props);
};

const beforeOpening = (
  { event, now, signedOut, signInHref }: OpeningProps,
  opensAt: string,
): WaitingMoment => ({
  title: formatOpening(event, opensAt),
  icon: <Clock className="size-6" />,
  figure: <Countdown to={opensAt} now={now} />,
  caption: 'to go',
  scene: QUEUE_SCENE.CROWD,
  explanation: `${describeNextTickets(event, opensAt, now)}This page opens by itself, so there is no need to refresh. Until then, look at the places and prices below.${signedOut ? ' Sign in now, and you can choose at once.' : ''}`,
  action: signedOut && (
    <ButtonLink href={signInHref} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
      Sign in to be ready
    </ButtonLink>
  ),
});

const soldOutMoment: WaitingMoment = {
  title: 'Every place is taken right now',
  figure: <BigWords>Sold out</BigWords>,
  caption: 'Places can still come back',
  scene: QUEUE_SCENE.OPEN,
  isSoldOut: true,
  explanation: 'If a place comes back, it shows here by itself, so there is no need to refresh.',
  politeAnnouncement: 'Sold out',
};

const onSale = ({ hasChosen, onShowSeats }: OpeningProps): WaitingMoment => ({
  title: 'Sales are open',
  figure: <BigWords>On sale</BigWords>,
  caption: 'Choose, then hold',
  scene: QUEUE_SCENE.OPEN,
  explanation: 'A place is yours once you hold it. Then you have time to pay.',
  politeAnnouncement: 'Sales are open. You can choose your place now.',
  action: (
    <Button
      tone={BUTTON_TONE.PRIMARY}
      onClick={onShowSeats}
      className={`max-lg:w-full ${hasChosen ? 'invisible' : ''}`}
    >
      Choose your place
    </Button>
  ),
});
