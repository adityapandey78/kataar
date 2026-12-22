import type { Metadata } from 'next';
import { EventPage } from '@/modules/event/pages/event-page';
import { fetchEvent } from '@/modules/event/services/fetch-event';

interface Props {
  params: Promise<{ store: string; eventId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store, eventId } = await params;
  const { name, venue } = await fetchEvent(store, eventId);
  return { title: name, description: `${name} at ${venue.name}` };
}

export default async function Page({ params }: Props) {
  const { store, eventId } = await params;
  return <EventPage storeSlug={store} event={await fetchEvent(store, eventId)} />;
}
