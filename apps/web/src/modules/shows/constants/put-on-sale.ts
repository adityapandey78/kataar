import type { ExploreState } from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';
import { exploreOnSale } from '@/modules/shows/helpers/explore-words';

/**
 * What someone is asked before an event goes on sale, wherever they do it. `opening` is when sales open, unless at once.
 * `dates`: so many go on sale together.
 */
export const putOnSale = (
  name: string,
  opening: string | null,
  explore: ExploreState | null,
  dates = 1,
) => {
  const from = opening === null ? '' : `, and buy from ${opening}`;
  if (dates > 1) {
    const words = `Put ${formatCount(dates)} dates on sale`;
    return {
      title: `${words}?`,
      body: `Buyers can choose any of them at once${from}. Venue and prices can no longer be changed, and everybody with a ticket hears of a new date. ${exploreOnSale(explore)}`,
      confirmLabel: words,
    };
  }
  return {
    title: `Put ${name} on sale?`,
    body: `Buyers can see it at once${opening === null ? ' and buy' : from}. The venue and prices can no longer be changed, and everybody with a ticket hears of a new date. ${exploreOnSale(explore)}`,
    confirmLabel: 'Put on sale',
  };
};
