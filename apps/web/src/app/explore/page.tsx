import type { Metadata } from 'next';
import { cache } from 'react';
import { api, messageOf } from '@/common/services/api';
import { discoverQuery, knownCity, parseFilters } from '@/modules/explore/helpers/filters';
import { exploreHref } from '@/modules/explore/helpers/address';
import { isForSearchEngines, searchText, searchTitle } from '@/modules/explore/helpers/search-engines';
import { ExplorePage } from '@/modules/explore/pages/explore-page';
import type { Results } from '@/modules/explore/types';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Asked once for the title and the page. An error leaves the page and its filters standing, so it is shown where the results would be. */
const ask = cache((query: string) =>
  api<Results>('GET', `/v1/discover?${query}`).then(
    (results) => ({ results, error: null }),
    (error: unknown) => ({ results: null, error: messageOf(error) }),
  ),
);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = parseFilters(await searchParams);
  const { results } = await ask(discoverQuery(filters, Date.now()));
  const counts = results?.counts ?? null;
  const city = knownCity(filters.city, counts?.cities ?? []);
  const title = searchTitle(filters, city);
  const description = searchText(filters, city, counts);
  const url = exploreHref(filters);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Kataar', type: 'website' },
    robots: isForSearchEngines(filters, counts?.total ?? null) ? undefined : { index: false },
  };
}

export default async function Page({ searchParams }: Props) {
  const filters = parseFilters(await searchParams);
  const query = discoverQuery(filters, Date.now());
  return <ExplorePage filters={filters} query={query} {...await ask(query)} />;
}
