import type { Metadata } from 'next';
import { buildStructuredData, summarizeEvent } from '@/modules/event/helpers/search-engines';
import { EventPage } from '@/modules/event/pages/event-page';
import { fetchEvent, fetchSeries } from '@/modules/event/services/fetch-event';
import { fetchStore } from '@/modules/store/services/fetch-store';

interface Props {
  params: Promise<{ store: string; eventId: string }>;
}

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { store, eventId } = await params;
  const event = await fetchEvent(store, eventId);
  const description = summarizeEvent(event);
  const url = `/${store}/events/${event.id}`;
  const images = event.poster
    ? [{ url: event.poster.shareUrl, width: 1200, height: 630, alt: `The poster of ${event.name}` }]
    : [];
  return {
    title: event.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: event.name, description, url, siteName: 'Kataar', type: 'website', images },
    twitter: { card: event.poster ? 'summary_large_image' : 'summary' },
  };
};

const Page = async ({ params }: Props) => {
  const { store, eventId } = await params;
  const [{ name, slug }, event] = await Promise.all([
    fetchStore(store),
    fetchEvent(store, eventId),
  ]);
  // Without its other dates this one can still be bought
  const series = event.seriesId ? await fetchSeries(store, event.seriesId).catch(() => null) : null;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildStructuredData(event, { name, slug }) }}
      />
      <EventPage storeSlug={store} storeName={name} event={event} series={series} />
    </>
  );
};

export default Page;
