import type { ReactNode } from 'react';
import { EventGlow } from '@/common/components/event-glow';

export const MyTicketsFrame = ({
  nextEventId,
  children,
}: {
  nextEventId?: string;
  children: ReactNode;
}) => (
  <EventGlow eventId={nextEventId}>
    <div className="mx-auto max-w-[84rem] px-5 pt-26 lg:px-10 lg:pt-32">{children}</div>
  </EventGlow>
);
