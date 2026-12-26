import type { ReactNode } from 'react';
import { EventGlow } from '@/common/components/event-glow';

export const Page = ({ showId, children }: { showId?: string; children: ReactNode }) => {
  const content = (
    <div className="mx-auto w-full max-w-[84rem] px-5 pt-8 pb-20 lg:px-10 lg:pt-12">{children}</div>
  );
  return showId ? <EventGlow eventId={showId}>{content}</EventGlow> : content;
};
