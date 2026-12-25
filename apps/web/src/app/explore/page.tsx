import type { Metadata } from 'next';
import { cache } from 'react';
import { HTTP_METHOD } from '@kataar/shared';
import { api, messageOf } from '@/common/services/api';
import { LIST_LAYOUT } from '@/modules/explore/constants/page';
import { exploreHref } from '@/modules/explore/helpers/address';
import { discoverQuery, knownCity, parseFilters } from '@/modules/explore/helpers/filters';
import { isStrolling, viewOf } from '@/modules/explore/helpers/page';
import {
  isForSearchEngines,
  searchText,
  searchTitle,
} from '@/modules/explore/helpers/search-engines';
import { ExplorePage } from '@/modules/explore/pages/explore-page';
import type { Filters, Results, ShelvesAnswer } from '@/modules/explore/types/explore';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Asked once for the title and the page. An error leaves the page and its filters standing, so it is shown where the results would be. */
const ask = cache((query: string) =>
  api<Results>(HTTP_METHOD.GET, `/v1/discover?${query}`).then(
    (results) => ({ results, error: null }),
    (error: unknown) => ({ results: null, error: messageOf(error) }),
  ),
);

/** The page is as good without them. */
const askShelves = (filters: Filters): Promise<ShelvesAnswer | null> | null =>
  isStrolling(filters)
    ? api<ShelvesAnswer>(
        HTTP_METHOD.GET,
        `/v1/discover/shelves?${new URLSearchParams(filters.city ? { city: filters.city } : {})}`,
      ).catch(() => null)
    : null;

export const generateMetadata = async ({ searchParams }: Props): Promise<Metadata> => {
  const filters = parseFilters(await searchParams);
  const { results } = await ask(discoverQuery(filters, Date.now()));
  const counts = results?.counts ?? null;
  const city = knownCity(filters.city, counts?.cities ?? []);
  const title = searchTitle(
    filters,
    city,
    results ? Date.parse(results.now) : Date.now(),
    counts !== null && viewOf(filters, counts) === LIST_LAYOUT.MONTHS,
  );
  const description = searchText(filters, city, counts);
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
  const [answer, shelves] = await Promise.all([ask(query), askShelves(filters)]);
  return <ExplorePage filters={filters} query={query} shelves={shelves} {...answer} />;
};

export default Page;
