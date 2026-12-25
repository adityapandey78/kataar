import type { ReactNode } from 'react';
import {
  type AskedSetting,
  DISCOVER_SORTS,
  type DiscoverSort,
  type Language,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { RadioChips } from '@/common/components/check-chips';
import { WideMenu } from '@/common/components/controls';
import { Filter } from '@/common/components/icons';
import { SETTING_NAMES } from '@/common/constants/visit';
import { plural } from '@/common/helpers/format';
import { languageName } from '@/common/helpers/languages';
import { AUDIENCE } from '@/modules/explore/constants/page';
import { extras, PRICE_NAMES, SORT_NAMES } from '@/modules/explore/helpers/filters';
import {
  asksForChildren,
  languageChoices,
  priceChoices,
  settingChoices,
} from '@/modules/explore/helpers/page';
import type { Counts, Filters, Price } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  /** What there is to choose from. Null while nobody knows. */
  counts: Counts | null;
  /** How many events there are now. Null while nobody knows. */
  total: number | null;
  onChange(next: Filters): void;
}

/** What is about the person and not about the list, so it does not stand in the title. */
export const FilterMenu = ({ filters, counts, total, onChange }: Props) => {
  const set = extras(filters).length;
  const prices = priceChoices(counts, filters.price);
  const languages = languageChoices(counts, filters);
  const settings = settingChoices(counts, filters.setting);
  return (
    <WideMenu
      title="Filters"
      face={<Face set={set} />}
      aria-label={set > 0 ? `Filters, ${set} set` : 'Filters'}
      data-name="Filters"
      className="btn explore-more"
      data-size="small"
      data-tone="plain"
    >
      {(close) => (
        <>
          {prices.length > 0 && (
            <RadioChips<Price | ''>
              legend="Price"
              value={filters.price ?? ''}
              options={['', ...prices]}
              name={(price) => (price ? PRICE_NAMES[price] : 'Any price')}
              onChange={(price) => onChange({ ...filters, price: price || null })}
            />
          )}
          {languages.length > 0 && (
            <RadioChips<Language | ''>
              legend="Language"
              value={filters.language ?? ''}
              options={['', ...languages]}
              name={(language) => (language ? languageName(language) : 'Any language')}
              onChange={(language) => onChange({ ...filters, language: language || null })}
            />
          )}
          {asksForChildren(counts, filters.forChildren) && (
            <RadioChips
              legend="Children"
              value={filters.forChildren ? AUDIENCE.CHILDREN : AUDIENCE.ANYBODY}
              options={[AUDIENCE.ANYBODY, AUDIENCE.CHILDREN] as const}
              name={(who) => (who === AUDIENCE.CHILDREN ? 'For children' : 'For anybody')}
              onChange={(who) => onChange({ ...filters, forChildren: who === AUDIENCE.CHILDREN })}
            />
          )}
          {settings.length > 0 && (
            <RadioChips<AskedSetting | ''>
              legend="Place"
              value={filters.setting ?? ''}
              options={['', ...settings]}
              name={(setting) => (setting ? SETTING_NAMES[setting] : 'Any place')}
              onChange={(setting) => onChange({ ...filters, setting: setting || null })}
            />
          )}
          <RadioChips<DiscoverSort>
            legend="Order"
            value={filters.sort}
            options={DISCOVER_SORTS}
            name={(sort) => SORT_NAMES[sort]}
            onChange={(sort) => onChange({ ...filters, sort })}
          />
          <Button className="mt-6 w-full" onClick={close}>
            {doneLabel(total)}
          </Button>
        </>
      )}
    </WideMenu>
  );
};

const doneLabel = (total: number | null): string => {
  if (total === null) {
    return 'Looking';
  }
  return total === 0 ? 'Nothing with these' : `Show ${plural(total, 'event')}`;
};

const Face = ({ set }: { set: number }): ReactNode => (
  <>
    <Filter />
    <span className="max-sm:sr-only">Filters</span>
    {set > 0 && <span className="explore-number">{set}</span>}
  </>
);
