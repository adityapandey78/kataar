import type { OutingLevel } from '@kataar/shared';
import { LevelBars } from '@/common/components/level-bars';
import { outingLine } from '@/common/helpers/visit-words';

interface Props {
  event: Parameters<typeof outingLine>[0] & { level: OutingLevel | null };
  className?: string;
}

/** How hard, how long, from which age: what decides whether somebody can come along. Nothing for an event that says no level. */
export const OutingFacts = ({ event, className = '' }: Props) => {
  const [level, ...rest] = outingLine(event);
  if (event.level === null) {
    return null;
  }
  return (
    <p className={`flex flex-wrap items-center gap-x-2.5 font-semibold ${className}`}>
      <span className="inline-flex items-center gap-1.5">
        <LevelBars level={event.level} className="!h-3.5 !w-4" />
        {level}
      </span>
      {rest.map((words) => (
        <span key={words}>{words}</span>
      ))}
    </p>
  );
};
