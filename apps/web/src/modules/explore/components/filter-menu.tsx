import { type ReactNode, useId } from 'react';
import { DISCOVER_SORTS, type DiscoverSort } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { WideMenu } from '@/common/components/controls';
import { Filter } from '@/common/components/icons';
import { plural } from '@/common/helpers/format';
import { extras, PRICE_NAMES, SORT_NAMES } from '@/modules/explore/helpers/filters';
import { type Filters, type Price, PRICES } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  /** How many events there are now. Null while nobody knows. */
  total: number | null;
  onChange(next: Filters): void;
}

/** What is about the person and not about the list, so it does not stand in the title. */
export function FilterMenu({ filters, total, onChange }: Props) {
  const set = extras(filters).length;
  return (
    <WideMenu title="Filters" face={<Face set={set} />} aria-label={set > 0 ? `Filters, ${set} set` : 'Filters'} data-name="Filters" className="btn explore-more" data-size="small" data-tone="plain">
      {(close) => (
        <>
          <Chips<Price | ''> legend="Price" value={filters.price ?? ''} options={['', ...PRICES]} name={(price) => (price ? PRICE_NAMES[price] : 'Any price')} onChange={(price) => onChange({ ...filters, price: price || null })} />
          <Chips<DiscoverSort> legend="Order" value={filters.sort} options={DISCOVER_SORTS} name={(sort) => SORT_NAMES[sort]} onChange={(sort) => onChange({ ...filters, sort })} />
          <Button className="mt-6 w-full" onClick={close}>
            {doneLabel(total)}
          </Button>
        </>
      )}
    </WideMenu>
  );
}

function doneLabel(total: number | null): string {
  if (total === null) return 'Looking';
  return total === 0 ? 'Nothing with these' : `Show ${plural(total, 'event')}`;
}

const Face = ({ set }: { set: number }): ReactNode => (
  <>
    <Filter />
    <span className="max-sm:sr-only">Filters</span>
    {set > 0 && <span className="explore-number">{set}</span>}
  </>
);

interface ChipsProps<Value extends string> {
  legend: string;
  value: Value;
  options: readonly Value[];
  name(value: Value): string;
  onChange(value: Value): void;
}

function Chips<Value extends string>({ legend, value, options, name, onChange }: ChipsProps<Value>) {
  const id = useId();
  return (
    <fieldset className="mt-5 min-w-0 first:mt-0">
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className="explore-chip">
            <input type="radio" name={id} className="sr-only" checked={value === option} onChange={() => onChange(option)} />
            {name(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
