import type { Metadata } from 'next';
import { fetchEvent } from '@/lib/store-pages';
import { EventPicker } from './event-picker';

interface Props {
  params: Promise<{ store: string; eventId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store, eventId } = await params;
  const { name, venue } = await fetchEvent(store, eventId);
  return { title: name, description: `${name} at ${venue.name}` };
}

export default async function EventPage({ params }: Props) {
  const { store, eventId } = await params;
  return <EventPicker storeSlug={store} event={await fetchEvent(store, eventId)} />;
}
