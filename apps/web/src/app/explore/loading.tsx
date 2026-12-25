'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { readAddress } from '@/modules/explore/helpers/address';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { ExplorePage } from '@/modules/explore/pages/explore-page';

/** The page as it will be, with its search and filters. Only what they find is missing. */
const Loading = () => {
  const filters = readAddress(usePathname(), Object.fromEntries(useSearchParams())) ?? NO_FILTERS;
  return <ExplorePage filters={filters} query="" results={null} shelves={null} error={null} />;
};

export default Loading;
