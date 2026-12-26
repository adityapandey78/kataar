import { BlankText } from '@/common/components/blank-text';
import { BlankHeadline } from '@/common/components/headline';
import { BlankTicket } from '@/common/components/ticket';
import { BlankPlace } from '@/modules/tickets/components/ticket-place';

export const TICKET_COLUMNS = 'grid gap-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24';

/** Nothing on it could be taken for a code, not even from afar. */
export const BlankTicketScreen = () => (
  // One ticket hangs higher than the lists of them, whose frame this stands in
  <div className={`-mt-9 lg:-mt-12 ${TICKET_COLUMNS}`}>
    <div className="max-lg:hidden lg:pt-10">
      <BlankHeadline />
      <p className="max-w-md text-xl leading-snug text-mute lg:mt-10">
        <BlankText width="92%" />
        <br />
        <BlankText width="70%" />
      </p>
    </div>
    <div className="mx-auto w-full max-w-[25rem]">
      <BlankTicket>
        <BlankPlace />
        <div className="mt-4 aspect-square rounded bg-white/5" />
      </BlankTicket>
    </div>
  </div>
);
