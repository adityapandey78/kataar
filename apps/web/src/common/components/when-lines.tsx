import { nightOf, whenLines } from '@/common/helpers/event-days';

interface Props {
  event: { startsAt: string; endsAt?: string | null; doorsAt?: string | null };
  timezone: string;
  /** Says which night it is, for what starts after midnight. */
  night?: boolean;
}

/** Every time of an event, each on its own line. */
export const WhenLines = ({
  event: { startsAt, endsAt = null, doorsAt = null },
  timezone,
  night = false,
}: Props) => {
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
