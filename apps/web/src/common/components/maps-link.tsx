import { Open } from '@/common/components/icons';
import { mapsLink, type Place } from '@/common/helpers/maps-link';

interface Props {
  place: Place;
  /** Which place, for whoever hears the link on its own. */
  of: string;
}

/** The way to a place, in a tab of its own, so that the page or the ticket stays open. */
export const MapsLink = ({ place, of }: Props) => (
  <a
    href={mapsLink(place)}
    target="_blank"
    rel="noreferrer"
    className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-3"
  >
    <Open className="size-4" />
    <span>
      Open in Google Maps
      <span className="sr-only"> to reach {of} (new tab)</span>
    </span>
  </a>
);
