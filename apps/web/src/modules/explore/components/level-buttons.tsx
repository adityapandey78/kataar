import { OUTING_LEVELS } from '@kataar/shared';
import { LevelBars } from '@/common/components/level-bars';
import { LEVEL_WORDS } from '@/common/constants/visit';
import { answerPress } from '@/common/helpers/early-press';
import type { Filters } from '@/modules/explore/types/explore';

/** The first question about an outing is "can I do it?", so its answer is on the page and not behind "Filters". It also teaches what the words mean. */
export const LevelButtons = ({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange(next: Filters): void;
}) => (
  <>
    <fieldset className="mt-6 grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
      <legend className="sr-only">How hard</legend>
      {OUTING_LEVELS.map((level) => (
        <button
          key={level}
          ref={answerPress}
          type="button"
          aria-pressed={level === filters.level}
          className="explore-level"
          onClick={() => onChange({ ...filters, level: level === filters.level ? null : level })}
        >
          <LevelBars level={level} />
          {LEVEL_WORDS[level].name}
        </button>
      ))}
    </fieldset>
    <output className="mt-3 block max-w-2xl text-mute empty:hidden">
      {filters.level && LEVEL_WORDS[filters.level].means}
    </output>
  </>
);
