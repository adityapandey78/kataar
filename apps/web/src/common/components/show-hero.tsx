import type { Picture } from '@kataar/shared';
import type { ReactNode } from 'react';
import { Digits } from '@/common/components/digits';
import { HouseCounts, HouseLine } from '@/common/components/house-line';
import { BlankPoster, Poster } from '@/common/components/poster';
import { BlankHeadline } from '@/common/components/headline';
import { Strokes } from '@/common/components/strokes';
import { formatCount } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';

interface Props {
  show: Show;
  heading: ReactNode;
  /** In place of the number sold, for a show nobody can buy yet. */
  instead?: ReactNode;
  selling?: boolean;
}

const SHEET = 'aspect-[4/5] w-full max-lg:hidden lg:order-2';
const STRIP = 'h-32 w-full lg:hidden';
/** A picture needs more room than a pattern. */
const STRIP_WITH_PICTURE = 'h-72 w-full lg:hidden';
const NUMBER = 'display text-[clamp(6.5rem,29vw,9rem)] !leading-[0.74] lg:text-[13rem]';
const HOUSE = 'mb-4 block h-11 lg:h-16';

/** The top of a page about one show: its poster, the words beside it, and its house as wide as the page. */
export const Stage = ({
  poster,
  house,
  children,
}: {
  poster: ReactNode;
  house?: ReactNode;
  children: ReactNode;
}) => (
  <>
    <div className="grid gap-x-14 gap-y-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {poster}
      <div className="flex min-w-0 flex-col justify-between gap-8">{children}</div>
    </div>
    {house && <div className="mt-8 lg:mt-10">{house}</div>}
  </>
);

/** With a name it is printed in full. Without one it is only the art, which the id alone decides. */
export const StagePoster = ({
  showId,
  name,
  picture,
}: {
  showId: string;
  name?: string;
  picture?: Picture | null;
}) => (
  <>
    <Poster seed={showId} name={name} picture={picture} className={SHEET} />
    <Poster
      seed={showId}
      strip
      picture={picture}
      className={picture ? STRIP_WITH_PICTURE : STRIP}
    />
  </>
);

export const StageSheet = () => (
  <>
    <BlankPoster className={SHEET} />
    <BlankPoster className={STRIP} />
  </>
);

/** One show and how full its house is, readable from across the office. */
export const ShowHero = ({ show, heading, instead, selling = true }: Props) => (
  <Stage
    poster={<StagePoster showId={show.id} name={show.name} picture={show.poster} />}
    house={
      !instead && (
        <>
          <HouseLine show={show} most={120} className={HOUSE} />
          {selling && <HouseCounts show={show} soldLastHour={show.soldLastHour} explained />}
        </>
      )
    }
  >
    {heading}
    {instead ?? (
      <p className="flex flex-wrap items-end gap-x-5">
        <span className={NUMBER}>
          <Digits>{formatCount(show.sold)}</Digits>
        </span>
        <span className="figures text-xl font-bold lg:text-2xl">
          of {formatCount(show.capacity)} sold
        </span>
      </p>
    )}
  </Stage>
);

/** The place of a show that is on its way. Where the address says which one it is, its poster is there already. */
export const ShowHeroBlank = ({ showId }: { showId?: string }) => (
  <Stage
    poster={showId ? <StagePoster showId={showId} /> : <StageSheet />}
    house={
      <>
        <span className={`text-[2.75rem] leading-none lg:text-[4rem] ${HOUSE}`}>
          <Strokes />
        </span>
        <p className="flex gap-x-7">
          <Strokes w="8ch" />
          <Strokes w="16ch" />
        </p>
      </>
    }
  >
    <div>
      <BlankHeadline max={13} />
      {showId ? (
        <>
          <p className="mt-4 text-lg">
            <Strokes w="28ch" />
          </p>
          {/* On a phone its links take two lines */}
          <p className="mt-2 grid h-22 content-around lg:h-11">
            <Strokes w="22ch" />
            <span className="lg:hidden">
              <Strokes w="14ch" />
            </span>
          </p>
        </>
      ) : (
        <p className="mt-4 text-lg leading-snug">
          <Strokes w="10ch" />
          <br />
          <Strokes w="28ch" />
        </p>
      )}
    </div>
    <p className="flex flex-wrap items-end gap-x-5">
      <span className={NUMBER}>
        <Strokes w="1.5em" />
      </span>
      <span className="text-xl font-bold lg:text-2xl">
        <Strokes w="10ch" />
      </span>
    </p>
  </Stage>
);
