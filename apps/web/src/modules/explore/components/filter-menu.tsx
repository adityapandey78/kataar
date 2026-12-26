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
import { PRICE_NAMES, SORT_NAMES } from '@/modules/explore/constants/filter-names';
import type { Price } from '@/modules/explore/constants/filters';
import { AUDIENCE, AUDIENCES } from '@/modules/explore/constants/page';
import {
  hasChildrenChoice,
  languageChoices,
  priceChoices,
  settingChoices,
} from '@/modules/explore/helpers/filter-choices';
import { listHiddenActiveFilters } from '@/modules/explore/helpers/filters';
import type { FilterMenuProps, ListControlProps } from '@/modules/explore/types/components';

export const FilterMenu = ({ filters, counts, eventCount, onChange }: FilterMenuProps) => {
  const activeCount = listHiddenActiveFilters(filters).length;
  return (
    <WideMenu
      title="Filters"
      buttonContent={<FiltersButtonContent activeCount={activeCount} />}
      aria-label={activeCount > 0 ? `Filters, ${activeCount} set` : 'Filters'}
      data-name="Filters"
      className="btn explore-more"
      data-size="small"
      data-tone="plain"
    >
      {(close) => (
        <>
          <FilterFields filters={filters} counts={counts} onChange={onChange} />
          <Button className="mt-6 w-full" onClick={close}>
            {closeButtonText(eventCount)}
          </Button>
        </>
      )}
    </WideMenu>
  );
};

const FiltersButtonContent = ({ activeCount }: { activeCount: number }) => (
  <>
    <Filter />
    <span className="max-sm:sr-only">Filters</span>
    {activeCount > 0 && <span className="explore-number">{activeCount}</span>}
  </>
);

const FilterFields = ({ filters, counts, onChange }: ListControlProps) => {
  const prices = priceChoices(counts, filters.price);
  const languages = languageChoices(counts, filters);
  const settings = settingChoices(counts, filters.setting);
  return (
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
      {hasChildrenChoice(counts, filters.forChildren) && (
        <RadioChips
          legend="Children"
          value={filters.forChildren ? AUDIENCE.CHILDREN : AUDIENCE.ANYBODY}
          options={AUDIENCES}
          name={(audience) => (audience === AUDIENCE.CHILDREN ? 'For children' : 'For anybody')}
          onChange={(audience) =>
            onChange({ ...filters, forChildren: audience === AUDIENCE.CHILDREN })
          }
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
    </>
  );
};

const closeButtonText = (eventCount: number | null): string => {
  if (eventCount === null) {
    return 'Looking';
  }
  return eventCount === 0 ? 'Nothing with these' : `Show ${plural(eventCount, 'event')}`;
};
