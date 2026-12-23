import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { CategoryChips } from '@/modules/explore/components/category-chips';
import { FilterRow } from '@/modules/explore/components/filter-row';
import type { Filters } from '@/modules/explore/types';
import '@/modules/explore/explore.css';

export default { title: 'Chips' } satisfies Meta;

export const Chips: StoryObj = {
  render: function Page() {
    const [filters, setFilters] = useState<Filters>({ q: '', category: 'music', city: null, when: null, price: null, sort: 'soonest' });
    return (
      <>
        <CategoryChips filters={filters} onChoose={setFilters} />
        <FilterRow filters={filters} cities={[]} onChange={setFilters} />
      </>
    );
  },
};
