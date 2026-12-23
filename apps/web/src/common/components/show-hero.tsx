import type { ReactNode } from 'react';
import { Digits } from '@/common/components/digits';
import { HouseCounts, HouseLine } from '@/common/components/house-line';
import { Poster } from '@/common/components/poster';
import { formatCount } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

interface Props {
  show: Show;
  heading: ReactNode;
  /** In place of the number sold, for a show nobody can buy yet. */
  instead?: ReactNode;
  selling?: boolean;
}

/** One show and how full its house is, readable from across the office. The line runs the width of the page. */
export function ShowHero({ show, heading, instead, selling = true }: Props) {
  return (
    <>
      <div className="grid gap-x-14 gap-y-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Poster seed={show.id} name={show.name} className="aspect-[4/5] w-full max-lg:hidden lg:order-2" />
        <Poster seed={show.id} strip className="h-32 w-full lg:hidden" />
        <div className="flex min-w-0 flex-col justify-between gap-8">
          {heading}
          {instead ?? (
            <p className="flex flex-wrap items-end gap-x-5">
              <span className="display text-[clamp(6.5rem,29vw,9rem)] !leading-[0.74] lg:text-[13rem]">
                <Digits>{formatCount(show.sold)}</Digits>
              </span>
              <span className="figures text-xl font-bold lg:text-2xl">of {formatCount(show.capacity)} sold</span>
            </p>
          )}
        </div>
      </div>
      {!instead && (
        <div className="mt-8 lg:mt-10">
          <HouseLine show={show} most={120} className="mb-4 block h-11 lg:h-16" />
          {selling && <HouseCounts show={show} soldLastHour={show.soldLastHour} />}
        </div>
      )}
    </>
  );
}
