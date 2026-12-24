import { BlankHeadline } from '@/common/components/headline';
import { Strokes } from '@/common/components/strokes';
import { Loading } from '@/common/components/waiting';
import { EventFacts, EventFrame } from '@/modules/event/components/event-frame';

/** All that the address says about an event, which is its poster. It stops at the date and the venue: what comes below them would be a guess. */
export const EventLoading = ({ eventId }: { eventId: string }) => (
  <EventFrame eventId={eventId}>
    <Loading what="the event" lead>
      <BlankHeadline max={18} />
      <EventFacts
        category={<Strokes w="12ch" />}
        date={
          <>
            <Strokes w="13ch" />
            <br />
            <Strokes w="7ch" />
          </>
        }
        venue={
          <>
            <Strokes w="11ch" />
            <br />
            <Strokes w="7ch" />
          </>
        }
      />
    </Loading>
  </EventFrame>
);
