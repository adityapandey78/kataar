import { Calendar, Open } from '@/common/components/icons';
import { googleCalendarLink } from '@/common/helpers/add-to-calendar';
import type { CalendarEntry } from '@/common/types/helpers';

const LINK = 'inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-3';

/** For whoever has tickets. `path` is the event's page. Only for what is drawn in the browser, which knows its own address. */
export const AddToCalendar = ({
  event,
  path,
  className = '',
}: {
  event: Omit<CalendarEntry, 'url'>;
  path: string;
  className?: string;
}) => {
  return (
    <div className={`flex flex-wrap gap-x-7 ${className}`}>
      {/* Not a `Link`: it leads to a file, which the phone or the computer opens in its own calendar */}
      <a href={`${path}/calendar.ics`} className={LINK}>
        <Calendar className="size-4" />
        Add to calendar
      </a>
      <a
        href={googleCalendarLink({ ...event, url: window.location.origin + path })}
        target="_blank"
        rel="noreferrer"
        className={LINK}
      >
        <Open className="size-4" />
        <span>
          Google Calendar<span className="sr-only"> (new tab)</span>
        </span>
      </a>
    </div>
  );
};
