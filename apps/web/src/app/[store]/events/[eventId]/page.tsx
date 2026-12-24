import type { Metadata } from 'next';
import { EventPage } from '@/modules/event/pages/event-page';
import { eventData, eventInOneLine } from '@/modules/event/helpers/search-engines';
import { fetchEvent } from '@/modules/event/services/fetch-event';
import { fetchStore } from '@/modules/store/services/fetch-store';

interface Props {
  params: Promise<{ store: string; eventId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store, eventId } = await params;
  const event = await fetchEvent(store, eventId);
  const description = eventInOneLine(event);
  const url = `/${store}/events/${event.id}`;
  return { title: event.name, description, alternates: { canonical: url }, openGraph: { title: event.name, description, url, siteName: 'Kataar', type: 'website' } };
}

export default async function Page({ params }: Props) {
  const { store, eventId } = await params;
  const [{ name, slug }, event] = await Promise.all([fetchStore(store), fetchEvent(store, eventId)]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: eventData(event, { name, slug }) }} />
      <EventPage storeSlug={store} storeName={name} event={event} />
    </>
  );
}
