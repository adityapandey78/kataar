import { LevelBars } from '@/common/components/level-bars';
import { outingSummary } from '@/common/helpers/visit-text';
import type { OutingFactsProps } from '@/common/types/components';

/** Nothing for an event that says no level. */
export const OutingFacts = ({ event, className = '' }: OutingFactsProps) => {
  if (event.level === null) {
    return null;
  }
  const [levelName, ...otherFacts] = outingSummary(event);
  return (
    <p className={`flex flex-wrap items-center gap-x-2.5 font-semibold ${className}`}>
      <span className="inline-flex items-center gap-1.5">
        <LevelBars level={event.level} className="!h-3.5 !w-4" />
        {levelName}
      </span>
      {otherFacts.map((fact) => (
        <span key={fact}>{fact}</span>
      ))}
    </p>
  );
};
