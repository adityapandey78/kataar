import type { ExploreState } from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';
import { exploreAfterPublishText } from '@/modules/shows/helpers/explore-text';

/** `opening` is when sales open, unless at once. */
export const putOnSaleQuestion = (
  name: string,
  opening: string | null,
  exploreState: ExploreState | null,
  dateCount = 1,
) => {
  const explore = exploreAfterPublishText(exploreState);
  if (dateCount > 1) {
    const action = `Put ${formatCount(dateCount)} dates on sale`;
    const buyFrom = opening === null ? '' : `, and buy from ${opening}`;
    return {
      title: `${action}?`,
      body: `Buyers can choose any of them at once${buyFrom}. Venue and prices can no longer be changed, and everybody with a ticket hears of a new date. ${explore}`,
      confirmLabel: action,
    };
  }
  const buyFrom = opening === null ? ' and buy' : `, and buy from ${opening}`;
  return {
    title: `Put ${name} on sale?`,
    body: `Buyers can see it at once${buyFrom}. The venue and prices can no longer be changed, and everybody with a ticket hears of a new date. ${explore}`,
    confirmLabel: 'Put on sale',
  };
};
