'use client';
import { useSearchParams } from 'next/navigation';
import { parseFilters } from '@/modules/explore/helpers/filters';
import { ExplorePage } from '@/modules/explore/pages/explore-page';

/** The page as it will be, with its search and filters. Only what they find is missing. */
export default function Loading() {
  return <ExplorePage filters={parseFilters(Object.fromEntries(useSearchParams()))} query="" results={null} error={null} />;
}
