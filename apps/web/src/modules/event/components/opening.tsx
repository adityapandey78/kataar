import { Button, ButtonLink } from '@/common/components/button';
import { Clock } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { BigWords, Countdown, Moment, type MomentProps } from '@/modules/event/components/moment';
import { QUEUE_SCENE } from '@/modules/event/constants/waiting-room';
import { nextTicketsWords, opensInWords } from '@/modules/event/helpers/batches';
import type { EventScreenProps } from '@/modules/event/types';

type Props = Pick<
  EventScreenProps,
  'event' | 'opensAt' | 'now' | 'signedOut' | 'signInHref' | 'error'
> & {
  soldOut: boolean;
  /** Something is chosen, so the way to the seats is known. */
  choosing: boolean;
  onLook(): void;
};

/** Before sales open, for an event without a waiting room. It stays in its place afterwards, so that the seats do not move just when people reach for them. */
export const Opening = ({ event, error, ...rest }: Props) => {
  return <Moment seed={event.id} error={error} {...momentOf({ event, ...rest })} />;
};

const momentOf = ({
  event,
  opensAt,
  now,
  signedOut,
  signInHref,
  soldOut,
  choosing,
  onLook,
}: Omit<Props, 'error'>): MomentProps => {
  if (opensAt !== null) {
    return {
      title: opensInWords(event, opensAt),
      icon: <Clock className="size-6" />,
      figure: <Countdown to={opensAt} now={now} />,
      under: 'to go',
      scene: QUEUE_SCENE.CROWD,
      words: `${nextTicketsWords(event, opensAt, now)}This page opens by itself, so there is no need to refresh. Until then, look at the places and prices below.${signedOut ? ' Sign in now, and you can choose at once.' : ''}`,
      action: signedOut && (
        <ButtonLink href={signInHref} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
          Sign in to be ready
        </ButtonLink>
      ),
    };
  }
  if (soldOut) {
    return {
      title: 'Every place is taken right now',
      figure: <BigWords>Sold out</BigWords>,
      under: 'Places can still come back',
      scene: QUEUE_SCENE.OPEN,
      soldOut: true,
      words: 'If a place comes back, it shows here by itself, so there is no need to refresh.',
      news: 'Sold out',
    };
  }
  return {
    title: 'Sales are open',
    figure: <BigWords>On sale</BigWords>,
    under: 'Choose, then hold',
    scene: QUEUE_SCENE.OPEN,
    words: 'A place is yours once you hold it. Then you have time to pay.',
    news: 'Sales are open. You can choose your place now.',
    action: (
      <Button
        tone={BUTTON_TONE.PRIMARY}
        onClick={onLook}
        className={`max-lg:w-full ${choosing ? 'invisible' : ''}`}
      >
        Choose your place
      </Button>
    ),
  };
};
