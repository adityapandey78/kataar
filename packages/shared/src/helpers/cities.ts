import { CITIES_BY_STATE } from '../constants/cities.ts';

export interface City {
  name: string;
  state: string;
  /** What an event's own city can say when it is here. */
  places: readonly string[];
  /** Everything that people call it, its places too. */
  names: readonly string[];
}

export const CITIES: readonly City[] = Object.entries(CITIES_BY_STATE).flatMap(([state, cities]) =>
  Object.entries(cities).map(([name, { places = [name], also = [] }]) => ({
    name,
    state,
    places,
    names: [...new Set([name, ...places, ...also])],
  })),
);

/** As names are compared. An event's city is compared the same way in a query, so there is no more to it than this. */
const plain = (text: string) => text.trim().toLowerCase();

const BY_NAME = new Map(
  CITIES.flatMap((city) => city.names.map((name) => [plain(name), city] as const)),
);

/** By any of its names: "bangalore" is Bengaluru, and "Thane" is Mumbai. */
export const cityNamed = (text: string): City | null => BY_NAME.get(plain(text)) ?? null;

const OF_STATE = Map.groupBy(CITIES, ({ state }) => plain(state.replaceAll(',', '')));

/** What a whole name means: every city of a state, or one city. */
export const citiesNamed = (text: string): City[] =>
  OF_STATE.get(plain(text)) ?? [cityNamed(text)].filter((city) => city !== null);

/** While somebody is typing: every city of which one of the names, or its state, begins with this. */
export const citiesStarting = (typed: string): City[] => {
  const start = plain(typed);
  if (!start) {
    return [];
  }
  return CITIES.filter(({ names, state }) =>
    [...names, state].some((name) => plain(name).startsWith(start)),
  );
};
