'use client';
import { useParams } from 'next/navigation';
import { EventLoading } from '@/modules/event/pages/event-loading';

export default function Loading() {
  return <EventLoading eventId={useParams<{ eventId: string }>().eventId} />;
}
