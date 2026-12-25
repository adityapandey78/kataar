import { nightOf, whenLines } from '@/common/helpers/event-days';
import type { WhenLinesProps } from '@/common/types/components';

/** Every time of an event, each on its own line. */
export const WhenLines = ({
  event: { startsAt, endsAt = null, doorsAt = null },
  timezone,
  night = false,
}: WhenLinesProps) => {
  const theNight = night ? nightOf(startsAt, timezone) : null;
  return (
    <>
      {whenLines({ startsAt, endsAt, doorsAt }, timezone).map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
      {theNight && <span className="mt-1 block font-normal text-mute">{theNight}</span>}
    </>
  );
};
