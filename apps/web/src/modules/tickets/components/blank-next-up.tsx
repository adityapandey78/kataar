import { BlankText } from '@/common/components/blank-text';
import { BlankHeadline } from '@/common/components/headline';
import { BlankTicket } from '@/common/components/ticket';
import { BlankPlace } from '@/modules/tickets/components/ticket-place';

/** Nothing on it could be taken for a real ticket. */
export const BlankNextUp = () => (
  <div className="grid gap-x-24 gap-y-9 lg:grid-cols-[minmax(0,1fr)_25rem]">
    <div className="lg:pt-4">
      <BlankHeadline max={17} lines={1} />
      <p className="mt-4 text-xl leading-snug font-bold lg:mt-7 lg:text-2xl">
        <BlankText width="14ch" />
      </p>
      <p className="text-lg text-mute">
        <BlankText width="21ch" />
      </p>
    </div>
    <div className="mx-auto w-full max-w-[25rem]">
      <BlankTicket>
        <BlankPlace />
      </BlankTicket>
    </div>
  </div>
);
