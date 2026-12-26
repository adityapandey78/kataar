import { nightBeforeText, eventTimeLines } from '@/common/helpers/event-days';
import type { EventTimesProps } from '@/common/types/components';

export const EventTimes = ({
  event: { startsAt, endsAt = null, doorsAt = null },
  timezone,
  night = false,
}: EventTimesProps) => {
  const nightText = night ? nightBeforeText(startsAt, timezone) : null;
  return (
    <>
      {eventTimeLines({ startsAt, endsAt, doorsAt }, timezone).map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
      {nightText && <span className="mt-1 block font-normal text-mute">{nightText}</span>}
    </>
  );
};
