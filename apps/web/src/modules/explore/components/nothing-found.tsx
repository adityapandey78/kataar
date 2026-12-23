import { Button } from '@/common/components/button';
import { Cross } from '@/common/components/cross';
import { Queue } from '@/common/components/queue';
import { setFilters } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types';

/** What stands in the way, each with its own way out. */
export function NothingFound({ filters, onChange, onClear }: { filters: Filters; onChange(next: Filters): void; onClear(): void }) {
  const set = setFilters(filters);
  if (set.length === 0) {
    return (
      <Empty title="Nothing on sale yet">
        <p className="text-lg text-mute">New events appear here as soon as they are announced.</p>
      </Empty>
    );
  }
  const elsewhere = filters.city !== null && set.length > 1;
  return (
    <Empty title="Nothing matches that">
      <ul aria-label="Filters that are set" className="flex flex-wrap gap-2">
        {set.map(({ key, name, without }) => (
          <li key={key} className="max-w-full">
            <button type="button" aria-label={`Remove ${name}`} className="explore-chip max-w-full gap-2.5" onClick={() => onChange(without)}>
              <span className="truncate">{name}</span>
              <Cross />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap gap-3.5">
        {elsewhere && <Button onClick={() => onChange({ ...filters, city: null })}>Look in every city</Button>}
        <Button onClick={onClear}>Clear filters</Button>
      </div>
    </Empty>
  );
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pt-6 pb-10 lg:pt-10">
      <Queue total={40} left={0} className="mb-7 max-w-md text-mute" />
      <h2 className="display mb-7 text-[clamp(2.75rem,12vw,4rem)] lg:text-[5rem]">{title}</h2>
      {children}
    </section>
  );
}
