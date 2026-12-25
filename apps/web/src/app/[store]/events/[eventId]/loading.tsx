'use client';
import { useParams } from 'next/navigation';
import { EventLoading } from '@/modules/event/pages/event-loading';

const Loading = () => {
  return <EventLoading eventId={useParams<{ eventId: string }>().eventId} />;
};

export default Loading;
