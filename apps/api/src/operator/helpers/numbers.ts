import type { Figures } from '@/modules/discover/services/figures.service.js';

/** What `pnpm operator numbers` prints. */
export const inWords = ({ sold, fromExplore, searches, listings, words }: Figures): string => {
  return [
    'The last four weeks',
    `Tickets got online: ${sold}, of which ${share(fromExplore, sold)} began on Explore`,
    `Searches: ${searches.asked}, of which ${share(searches.foundNothing, searches.asked)} found nothing`,
    `On Explore now: ${listings.listed}, of which ${share(listings.whole, listings.listed)} have all that the listing check asks for`,
    ...titled(
      'Looked for and not found',
      searches.missing.map(
        ({ words: typed, city, kind, times }) =>
          `${times}  ${[typed || '(no words)', kind, city].filter(Boolean).join(', ')}`,
      ),
    ),
    ...titled(
      'What organizers call what fits no type',
      words.map(({ word, events }) => `${events}  ${word}`),
    ),
  ].join('\n');
};

const titled = (title: string, lines: string[]): string[] =>
  lines.length > 0 ? [`\n${title}`, ...lines.map((line) => `  ${line}`)] : [];

const share = (part: number, all: number): string =>
  all === 0 ? '0' : `${part} (${Math.round((part / all) * 100)}%)`;
