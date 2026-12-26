import { SHELF_NAME, type ShelfName } from '@kataar/shared';

/** What stands over a shelf of Explore, and what its organizer reads about it. The one for a language is named after it. */
export const SHELF_TITLES: Readonly<
  Record<Exclude<ShelfName, typeof SHELF_NAME.IN_LANGUAGE>, string>
> = {
  [SHELF_NAME.WEEKEND]: 'This weekend',
  [SHELF_NAME.PICKED]: 'Picked by Kataar',
  [SHELF_NAME.AFFORDABLE]: 'Under ₹500',
  [SHELF_NAME.FOR_CHILDREN]: 'For children',
  [SHELF_NAME.NEXT_WEEKEND]: 'Next weekend',
  [SHELF_NAME.FRESH]: 'New this week',
  [SHELF_NAME.FESTIVALS]: 'Festivals',
  [SHELF_NAME.OUTDOORS]: 'Under the open sky',
};
