import type { Metadata } from 'next';
import { cache } from 'react';
import { api, messageOf } from '@/common/services/api';
import { discoverQuery, knownCity, parseFilters } from '@/modules/explore/helpers/filters';
import { titleParts, titleText } from '@/modules/explore/helpers/title';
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
  const city = knownCity(filters.city, results?.counts?.cities ?? []);
  return {
    title: titleText(titleParts(filters, city)),
    description: 'Concerts, comedy, theatre, workshops, matches and more. Find something to go to, and see what is still free.',
    // Every combination of filters is the same list again
    alternates: { canonical: city ? `/explore?${new URLSearchParams({ city })}` : '/explore' },
  };
}

export default async function Page({ searchParams }: Props) {
  const filters = parseFilters(await searchParams);
  const query = discoverQuery(filters, Date.now());
  return <ExplorePage filters={filters} query={query} {...await ask(query)} />;
}
