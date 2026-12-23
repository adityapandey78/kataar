import { BlankHeadline } from '@/common/components/headline';
import { Strokes } from '@/common/components/strokes';
import { BlankSeat, BlankTicket } from '@/common/components/ticket';

/** The seat's side of the stub, before it is known. */
export const BlankPlace = () => (
  <div className="flex items-end justify-between gap-5">
    <p className="min-w-0 pb-1 leading-tight font-semibold">
      <Strokes w="8ch" />
    </p>
    <BlankSeat />
  </div>
);

/** Where the next event will stand, laid out as `NextUp` is. Nothing on it could be taken for a real ticket. */
export const TicketsBlank = () => (
  <div className="grid gap-x-24 gap-y-9 lg:grid-cols-[minmax(0,1fr)_25rem]">
    <div className="lg:pt-4">
      <BlankHeadline max={17} lines={1} />
      <p className="mt-4 text-xl leading-snug font-bold lg:mt-7 lg:text-2xl">
        <Strokes w="14ch" />
      </p>
      <p className="text-lg text-mute">
        <Strokes w="21ch" />
      </p>
    </div>
    <div className="mx-auto w-full max-w-[25rem]">
      <BlankTicket>
        <BlankPlace />
      </BlankTicket>
    </div>
  </div>
);
