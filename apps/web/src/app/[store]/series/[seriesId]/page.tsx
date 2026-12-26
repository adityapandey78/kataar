import { redirect } from 'next/navigation';
import { findNextDate } from '@/modules/event/helpers/dates';
import { fetchSeries } from '@/modules/event/services/fetch-event';

interface Props {
  params: Promise<{ store: string; seriesId: string }>;
}

/** The address for a poster or a profile, which stays right all season: it goes on to the next date with places. */
const Page = async ({ params }: Props) => {
  const { store, seriesId } = await params;
  const { dates } = await fetchSeries(store, seriesId);
  const next = findNextDate(dates);
  redirect(next ? `/${store}/events/${next.id}` : `/${store}`);
};

export default Page;
