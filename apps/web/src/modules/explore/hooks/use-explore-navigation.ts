import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { exploreHref, readAddress } from '@/modules/explore/helpers/address';
import type { Filters } from '@/modules/explore/types/explore';

/** The address is the state: every filter is a visit to another address, answered by the server. */
export const useExploreNavigation = (answeredFilters: Filters) => {
  const router = useRouter();
  const [isSearching, startSearch] = useTransition();
  // What was just pressed shows at once; the results follow
  const [filters, showFilters] = useOptimistic(answeredFilters);

  const openList = (nextFilters: Filters) =>
    startSearch(() => {
      showFilters(nextFilters);
      router.push(exploreHref(nextFilters), { scroll: false });
    });

  const openHref = (href: string) => {
    const { pathname, searchParams } = new URL(href, window.location.origin);
    const listFilters = readAddress(pathname, Object.fromEntries(searchParams));
    if (listFilters) {
      openList(listFilters);
    } else {
      startSearch(() => router.push(href));
    }
  };

  const retry = () => startSearch(() => router.refresh());

  return { filters, isSearching, openList, openHref, retry };
};
