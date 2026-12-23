import type { ReactNode } from 'react';
import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Cross } from '@/common/components/icons';
import { setFilters } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types';

/** What stands in the way, each with its own way out. */
export function NothingFound({ filters, onChange, onClear }: { filters: Filters; onChange(next: Filters): void; onClear(): void }) {
  const set = setFilters(filters);
  if (set.length === 0) {
    return (
      <Place>
        <Empty title="Nothing on sale right now" line="none" size="part">
          An empty stage. New events show up here as organizers add them.
        </Empty>
      </Place>
    );
  }
  const elsewhere = filters.city !== null && set.length > 1;
  return (
    <Place>
      <Empty title="Nothing matches that" line="gap" size="part">
        {set.length > 1 ? 'One of these is too picky. Tap it to take it away.' : 'Tap it to take it away.'}
      </Empty>
      <ul aria-label="Filters that are set" className="mt-5 flex flex-wrap gap-2">
        {set.map(({ key, name, without }) => (
          <li key={key} className="max-w-full">
            <button type="button" aria-label={`Remove ${name}`} data-name="" className="explore-chip max-w-full gap-2.5" onClick={() => onChange(without)}>
              <span className="truncate">{name}</span>
              <Cross className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap gap-3.5">
        {elsewhere && <Button onClick={() => onChange({ ...filters, city: null })}>Look in every city</Button>}
        <Button onClick={onClear}>Clear filters</Button>
      </div>
    </Place>
  );
}

const Place = ({ children }: { children: ReactNode }) => <div className="pt-6 pb-10 lg:pt-10">{children}</div>;
