import { Cross } from '@/common/components/icons';
import { answerPress } from '@/common/helpers/early-press';
import type { Filters } from '@/modules/explore/types/explore';
import type { SetFilter } from '@/modules/explore/types/helpers';

/** Each takes itself off. */
export const SetChips = ({
  set,
  onChange,
}: {
  set: SetFilter[];
  onChange(next: Filters): void;
}) => (
  <ul aria-label="Filters that are set" className="flex flex-wrap gap-2">
    {set.map(({ key, name, without }) => (
      <li key={key} className="max-w-full">
        <button
          ref={answerPress}
          type="button"
          aria-label={`Remove ${name}`}
          data-name=""
          className="chip max-w-full gap-2.5"
          onClick={() => onChange(without)}
        >
          <span className="truncate">{name}</span>
          <Cross className="size-4" />
        </button>
      </li>
    ))}
  </ul>
);
