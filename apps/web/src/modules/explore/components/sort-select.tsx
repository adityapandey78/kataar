import { DISCOVER_SORTS, type DiscoverSort } from '@kataar/shared';
import { Filter } from '@/common/components/icons';
import { Select } from '@/common/components/select';

const NAMES: Readonly<Record<DiscoverSort, string>> = { soonest: 'Soonest first', price: 'Lowest price first' };
const OPTIONS = DISCOVER_SORTS.map((value) => ({ value, label: NAMES[value] }));

export const SortSelect = ({ value, onChange }: { value: DiscoverSort; onChange(sort: DiscoverSort): void }) => (
  <Select look="pill" icon={<Filter className="size-4" />} label="Sort" value={value} options={OPTIONS} onChange={(sort) => onChange(sort as DiscoverSort)} />
);
