import type { Metadata } from 'next';
import { cache } from 'react';
import { HTTP_METHOD } from '@kataar/shared';
import { api, messageOf } from '@/common/services/api';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import { exploreHref } from '@/modules/explore/helpers/address';
import { discoverQuery } from '@/modules/explore/helpers/discover-query';
import { findCityName } from '@/modules/explore/helpers/filters';
import { chooseLayout, isStrolling } from '@/modules/explore/helpers/page-layout';
import {
  isForSearchEngines,
  searchDescription,
  searchTitle,
} from '@/modules/explore/helpers/search-engines';
import { parseFilters } from '@/modules/explore/helpers/search-params';
import { ExplorePage } from '@/modules/explore/pages/explore-page';
import type { Filters, Results, ShelvesAnswer } from '@/modules/explore/types/explore';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Asked once for the title and the page together. An error is an answer too: the page and its filters stay, and say it where the results would be. */
const searchEvents = cache((query: string) =>
  api<Results>(HTTP_METHOD.GET, `/v1/discover?${query}`).then(
    (results) => ({ results, error: null }),
    (error: unknown) => ({ results: null, error: messageOf(error) }),
  ),
);

/** An extra, for whoever is only looking around: when they do not load, the page is as good without them. */
const loadShelves = async (filters: Filters): Promise<ShelvesAnswer | null> => {
  if (!isStrolling(filters)) {
    return null;
  }
  const params = new URLSearchParams(filters.city ? { city: filters.city } : {});
  return api<ShelvesAnswer>(HTTP_METHOD.GET, `/v1/discover/shelves?${params}`).catch(() => null);
};

export const generateMetadata = async ({ searchParams }: Props): Promise<Metadata> => {
  const filters = parseFilters(await searchParams);
  const { results } = await searchEvents(discoverQuery(filters, Date.now()));
  const counts = results?.counts ?? null;
  const now = results ? Date.parse(results.now) : Date.now();
  const cityName = findCityName(filters.city, counts?.cities ?? []);
  const isListedByMonth = counts !== null && chooseLayout(filters, counts) === LIST_LAYOUT.MONTHS;
  const title = searchTitle(filters, cityName, now, isListedByMonth);
  const description = searchDescription(filters, cityName, counts);
  const url = exploreHref(filters);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Kataar', type: 'website' },
    robots: isForSearchEngines(filters, counts?.total ?? null) ? undefined : { index: false },
  };
};

const Page = async ({ searchParams }: Props) => {
  const filters = parseFilters(await searchParams);
  const query = discoverQuery(filters, Date.now());
  const [answer, shelves] = await Promise.all([searchEvents(query), loadShelves(filters)]);
  return <ExplorePage filters={filters} query={query} shelves={shelves} {...answer} />;
};

export default Page;
