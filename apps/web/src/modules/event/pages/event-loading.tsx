import { BlankText } from '@/common/components/blank-text';
import { BlankHeadline } from '@/common/components/headline';
import { Loading } from '@/common/components/waiting';
import { EventFacts, EventFrame } from '@/modules/event/components/event-frame';

/** All that the address says about an event, which is its poster. It stops at the date and the venue: what comes below them would be a guess. */
export const EventLoading = ({ eventId }: { eventId: string }) => (
  <EventFrame eventId={eventId}>
    <Loading what="the event" isMain>
      <BlankHeadline max={18} />
      <EventFacts
        category={<BlankText width="12ch" />}
        date={
          <>
            <BlankText width="13ch" />
            <br />
            <BlankText width="7ch" />
          </>
        }
        venue={
          <>
            <BlankText width="11ch" />
            <br />
            <BlankText width="7ch" />
          </>
        }
      />
    </Loading>
  </EventFrame>
);
