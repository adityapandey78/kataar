import { OUTING_LEVELS } from '@kataar/shared';
import { LevelBars } from '@/common/components/level-bars';
import { LEVEL_WORDS } from '@/common/constants/visit';
import { replayEarlyPress } from '@/common/helpers/early-press';
import type { Filters } from '@/modules/explore/types/explore';

export const LevelButtons = ({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange(filters: Filters): void;
}) => (
  <>
    <fieldset className="mt-6 grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
      <legend className="sr-only">How hard</legend>
      {OUTING_LEVELS.map((level) => {
        const isChosen = level === filters.level;
        return (
          <button
            key={level}
            ref={replayEarlyPress}
            type="button"
            aria-pressed={isChosen}
            className="explore-level"
            onClick={() => onChange({ ...filters, level: isChosen ? null : level })}
          >
            <LevelBars level={level} />
            {LEVEL_WORDS[level].name}
          </button>
        );
      })}
    </fieldset>
    <output className="mt-3 block max-w-2xl text-mute empty:hidden">
      {filters.level && LEVEL_WORDS[filters.level].means}
    </output>
  </>
);
