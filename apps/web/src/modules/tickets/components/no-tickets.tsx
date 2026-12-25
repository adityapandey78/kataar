import type { ReactNode } from 'react';
import { Empty } from '@/common/components/empty';
import { BlankSeat, BlankTicket } from '@/common/components/ticket';

/** For somebody who has never bought: a ticket that is waiting for them. */
export const NoTickets = ({
  title,
  children,
  action,
}: {
  title: string;
  children: string;
  action: ReactNode;
}) => (
  <Empty
    as="h1"
    title={title}
    action={action}
    picture={
      <BlankTicket>
        <div className="flex items-end justify-between gap-5">
          <div>
            <p className="label opacity-85">Name</p>
            <p className="display mt-1 text-[1.75rem]">You</p>
          </div>
          <BlankSeat />
        </div>
      </BlankTicket>
    }
  >
    {children}
  </Empty>
);
