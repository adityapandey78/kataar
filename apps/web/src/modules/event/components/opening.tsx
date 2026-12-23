import { Button, ButtonLink } from '@/common/components/button';
import { formatDayTime } from '@/common/helpers/format';
import type { EventScreenProps } from '@/modules/event/types';
import { BigWords, Countdown, Moment, type MomentProps } from '@/modules/event/components/moment';

type Props = Pick<EventScreenProps, 'event' | 'opensAt' | 'now' | 'viewer' | 'signInHref' | 'error'> & {
  soldOut: boolean;
  /** Something is chosen, so the way to the seats is known. */
  choosing: boolean;
  onLook(): void;
};

/** Before sales open, for an event without a waiting room. It stays in its place afterwards, so that the seats do not move just when people reach for them. */
export function Opening({ event, error, ...rest }: Props) {
  return <Moment seed={event.id} error={error} {...momentOf({ event, ...rest })} />;
}

function momentOf({ event, opensAt, now, viewer, signInHref, soldOut, choosing, onLook }: Omit<Props, 'error'>): MomentProps {
  if (opensAt !== null) {
    return {
      title: `Sales open ${formatDayTime(opensAt, event.venue.timezone)}`,
      figure: <Countdown to={opensAt} now={now} />,
      under: 'to go',
      scene: 'crowd',
      words: `This page opens by itself, so there is no need to refresh. Until then, look at the places and prices below.${viewer === null ? ' Sign in now, and you can choose at once.' : ''}`,
      action: viewer === null && (
        <ButtonLink href={signInHref} tone="rani" className="max-lg:w-full">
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
      scene: 'open',
      soldOut: true,
      words: 'Seats come back when someone runs out of time to pay, and this page updates by itself when they do.',
      news: 'Sold out',
    };
  }
  return {
    title: 'Sales are open',
    figure: <BigWords>On sale</BigWords>,
    under: 'Choose, then hold',
    scene: 'open',
    words: 'A place is yours once you hold it. Then you have time to pay.',
    news: 'Sales are open. You can choose your place now.',
    action: (
      <Button tone="rani" onClick={onLook} className={`max-lg:w-full ${choosing ? 'invisible' : ''}`}>
        Choose your place
      </Button>
    ),
  };
}
