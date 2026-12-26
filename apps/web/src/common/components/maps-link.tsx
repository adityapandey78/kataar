import { Open } from '@/common/components/icons';
import { mapsLink } from '@/common/helpers/maps-link';
import type { MapsLinkProps } from '@/common/types/components';

export const MapsLink = ({ place, placeLabel }: MapsLinkProps) => (
  <a
    href={mapsLink(place)}
    target="_blank"
    rel="noreferrer"
    className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-3"
  >
    <Open className="size-4" />
    <span>
      Open in Google Maps
      <span className="sr-only"> to reach {placeLabel} (new tab)</span>
    </span>
  </a>
);
