import type { ExploreState } from '@kataar/shared';
import { exploreOnSale } from '@/modules/shows/helpers/explore-words';

/** What someone is asked before an event goes on sale, wherever they do it. `opening` is when sales open, unless at once. */
export const putOnSale = (name: string, opening: string | null, explore: ExploreState | null) => ({
  title: `Put ${name} on sale?`,
  body: `Buyers can see it at once${opening === null ? ' and buy' : `, and buy from ${opening}`}. The date, venue and prices can no longer be changed. ${exploreOnSale(explore)}`,
});
