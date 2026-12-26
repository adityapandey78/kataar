import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { BUTTON_TONE, EMPTY_REASON } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { NoTickets } from '@/modules/tickets/components/no-tickets';

export const NothingComing = ({ hasPastShows }: { hasPastShows: boolean }) => {
  const exploreLink = (
    <ButtonLink href={ROUTE.EXPLORE} tone={BUTTON_TONE.PRIMARY}>
      Explore events
    </ButtonLink>
  );
  if (hasPastShows) {
    return (
      <Empty
        as="h1"
        reason={EMPTY_REASON.NOTHING_YET}
        title="Nothing coming up"
        action={exploreLink}
      >
        What you had before is further down. Ready for the next one?
      </Empty>
    );
  }
  return (
    <NoTickets title="No tickets yet" action={exploreLink}>
      Nothing in your pocket so far. When you buy a ticket, it lands here with its entry code.
    </NoTickets>
  );
};
