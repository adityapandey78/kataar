import Link from 'next/link';
import { HouseLine } from '@/common/components/house-line';
import { Poster } from '@/common/components/poster';
import { ShowLabel } from '@/common/components/show-label';
import { formatCount, formatDayTime, formatMoney } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

/** One show in a list: its poster, its house, and what it has brought in for those who may know. */
export function ShowRow({ show, now }: { show: Show; now: string }) {
  const { id, name, startsAt, venue, capacity, sold, held, sales, status } = show;
  return (
    <li>
      <Link href={`/dashboard/shows/${id}`} className="poster-link row-link grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3.5 py-5 lg:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1.15fr)_9.5rem] lg:gap-x-7">
        <Poster seed={id} name={name} className="aspect-[4/5] w-full" />
        <span className="min-w-0 max-lg:col-span-2">
          <span className="display block text-[1.625rem] !leading-[1.02] lg:text-[1.875rem]">{name}</span>
          <span className="mt-1.5 block leading-snug text-mute">
            {formatDayTime(startsAt, venue.timezone)}
            <br />
            {venue.name}
          </span>
        </span>
        <span className="max-lg:contents">
          <HouseLine show={show} most={60} className="block h-6 max-lg:col-span-3 lg:h-7" />
          <span className="figures flex max-lg:col-span-2 max-lg:-mt-1 max-lg:self-start lg:mt-2 flex-wrap gap-x-5 font-semibold">
            <span>{status === 'draft' ? `${formatCount(capacity)} places` : `${formatCount(sold)} of ${formatCount(capacity)} sold`}</span>
            {held > 0 && <span className="text-rani">{formatCount(held)} being paid for</span>}
          </span>
        </span>
        <span className="figures flex flex-col items-end gap-1 text-right max-lg:-mt-1 max-lg:self-start">
          <ShowLabel show={show} now={now} />
          {sales && sales.grossMinor > 0 && <span className="text-mute">{formatMoney(sales.grossMinor, sales.currency)}</span>}
        </span>
      </Link>
    </li>
  );
}
