import type { ExploreState, Json, ExploreStanding } from '@kataar/shared';

type Standing = Json<ExploreStanding>;

/** Where an event on sale stands with Explore, and what its organizer can do about it. `places`: under which names people find it, unless it has none. */
export function exploreWords({ state, reason }: Standing, places: string | null): { title: string; text: string } {
  switch (state) {
    case 'shown':
      return { title: 'On Explore', text: places === null ? 'In the full list, but under no category.' : `Buyers find it under ${places}.` };
    case 'waiting':
      return { title: 'Not on Explore yet', text: 'We are checking your store, and you hear from us within a working day. Your link works.' };
    case 'not_yet':
      return { title: 'Not on Explore yet', text: `${reason ?? ''} Answer our email once that is done, and we look again within a working day. Your link works.`.trim() };
    case 'off':
      return { title: 'Not on Explore, because you chose so', text: 'Only people with your link can see it.' };
    case 'taken_off':
      return { title: 'Off Explore for now', text: `${reason ?? ''} Your link and all tickets keep working. Do you see it differently? Answer our email and tell us why.`.trim() };
  }
}

/** What happens on Explore once it is on sale. Null: the event has just been typed, and whether we have checked the store is not known here. */
export function exploreOnSale(state: ExploreState | null): string {
  switch (state) {
    case 'shown':
      return 'Explore shows it within a minute.';
    case 'off':
    case 'taken_off':
      return 'Explore does not show it.';
    case 'waiting':
    case 'not_yet':
      return 'It is on Explore once we have checked your store.';
    case null:
      return 'Explore shows it too, once we have checked your store. We do that a single time.';
  }
}
