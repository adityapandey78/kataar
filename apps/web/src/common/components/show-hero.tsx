import type { ReactNode } from 'react';
import type { Picture } from '@kataar/shared';
import { BlankText } from '@/common/components/blank-text';
import { CapacityCounts, CapacityBar } from '@/common/components/capacity-bar';
import { Digits } from '@/common/components/digits';
import { BlankHeadline } from '@/common/components/headline';
import { BlankPoster, Poster } from '@/common/components/poster';
import { formatCount } from '@/common/helpers/format';
import type { ShowHeroProps } from '@/common/types/components';

const POSTER = 'aspect-[4/5] w-full max-lg:hidden lg:order-2';
const POSTER_STRIP = 'h-32 w-full lg:hidden';
const PICTURE_STRIP = 'h-72 w-full lg:hidden';
const SOLD_COUNT = 'display text-[clamp(6.5rem,29vw,9rem)] !leading-[0.74] lg:text-[13rem]';
const CAPACITY_BAR = 'mb-4 block h-11 lg:h-16';

export const HeroLayout = ({
  poster,
  capacity,
  children,
}: {
  poster: ReactNode;
  capacity?: ReactNode;
  children: ReactNode;
}) => (
  <>
    <div className="grid gap-x-14 gap-y-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {poster}
      <div className="flex min-w-0 flex-col justify-between gap-8">{children}</div>
    </div>
    {capacity && <div className="mt-8 lg:mt-10">{capacity}</div>}
  </>
);

/** Without a name it is only the art, which the id alone decides. */
export const HeroPoster = ({
  showId,
  name,
  picture,
}: {
  showId: string;
  name?: string;
  picture?: Picture | null;
}) => (
  <>
    <Poster seed={showId} name={name} picture={picture} className={POSTER} />
    <Poster
      seed={showId}
      strip
      picture={picture}
      className={picture ? PICTURE_STRIP : POSTER_STRIP}
    />
  </>
);

export const BlankHeroPoster = () => (
  <>
    <BlankPoster className={POSTER} />
    <BlankPoster className={POSTER_STRIP} />
  </>
);

export const ShowHero = ({ show, heading, headline, selling = true }: ShowHeroProps) => (
  <HeroLayout
    poster={<HeroPoster showId={show.id} name={show.name} picture={show.poster} />}
    capacity={
      !headline && (
        <>
          <CapacityBar show={show} maxStrokes={120} className={CAPACITY_BAR} />
          {selling && <CapacityCounts show={show} soldLastHour={show.soldLastHour} hasHelp />}
        </>
      )
    }
  >
    {heading}
    {headline ?? (
      <p className="flex flex-wrap items-end gap-x-5">
        <span className={SOLD_COUNT}>
          <Digits>{formatCount(show.sold)}</Digits>
        </span>
        <span className="figures text-xl font-bold lg:text-2xl">
          of {formatCount(show.capacity)} sold
        </span>
      </p>
    )}
  </HeroLayout>
);

export const BlankShowHero = ({ showId }: { showId?: string }) => (
  <HeroLayout
    poster={showId ? <HeroPoster showId={showId} /> : <BlankHeroPoster />}
    capacity={
      <>
        <span className={`text-[2.75rem] leading-none lg:text-[4rem] ${CAPACITY_BAR}`}>
          <BlankText />
        </span>
        <p className="flex gap-x-7">
          <BlankText width="8ch" />
          <BlankText width="16ch" />
        </p>
      </>
    }
  >
    <div>
      <BlankHeadline max={13} />
      {showId ? <BlankShowDetails /> : <BlankShowSummary />}
    </div>
    <p className="flex flex-wrap items-end gap-x-5">
      <span className={SOLD_COUNT}>
        <BlankText width="1.5em" />
      </span>
      <span className="text-xl font-bold lg:text-2xl">
        <BlankText width="10ch" />
      </span>
    </p>
  </HeroLayout>
);

const BlankShowDetails = () => (
  <>
    <p className="mt-4 text-lg">
      <BlankText width="28ch" />
    </p>
    {/* On a phone its links take two lines */}
    <p className="mt-2 grid h-22 content-around lg:h-11">
      <BlankText width="22ch" />
      <span className="lg:hidden">
        <BlankText width="14ch" />
      </span>
    </p>
  </>
);

const BlankShowSummary = () => (
  <p className="mt-4 text-lg leading-snug">
    <BlankText width="10ch" />
    <br />
    <BlankText width="28ch" />
  </p>
);
