import { notFound } from 'next/navigation';
import { WEB_URL } from '@/common/constants/web-url';
import { calendarFile } from '@/common/helpers/add-to-calendar';
import { fetchEvent } from '@/modules/event/services/fetch-event';

interface Props {
  params: Promise<{ store: string; eventId: string }>;
}

/** An address of its own and not a file made in the browser: an iPhone opens its calendar for it, and it works from a mail. */
export const GET = async (_request: Request, { params }: Props): Promise<Response> => {
  const { store, eventId } = await params;
  const { id, name, startsAt, endsAt, endIsGuess, isPass, cancelled, venue, now } =
    await fetchEvent(store, eventId);
  // One entry from the first date to the last would block every day between them
  if (isPass || cancelled) {
    notFound();
  }
  const file = calendarFile(
    {
      id,
      name,
      startsAt,
      endsAt,
      endIsGuess,
      venue: venue.name,
      address: venue.address,
      city: venue.city,
      url: `${WEB_URL}/${store}/events/${id}`,
    },
    now,
  );
  return new Response(file, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="event.ics"',
      'x-robots-tag': 'noindex',
    },
  });
};
