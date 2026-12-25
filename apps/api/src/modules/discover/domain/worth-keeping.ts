import { cityNamed } from '@kataar/shared';
import { tellingWords } from '@/modules/discover/domain/search-terms.js';

/** What a search was for, as far as we write it down. */
export interface SearchKept {
  words: string;
  city: string;
  kind: string;
}

interface Asked {
  q?: string;
  city?: string;
  category?: string;
  type?: string;
  from?: string;
  to?: string;
  maxPriceMinor?: number;
  language?: string;
  setting?: string;
  forChildren?: string;
  level?: string;
}

/** Six digits without a letter between them, in any script. Nobody looks for an event by it, and it could be a phone number or a card. */
const LONG_NUMBER = /(?:\p{N}[^\p{L}\p{N}]*){6}/u;
const MOST_LETTERS = 60;

/** Whoever chose nothing sees everything, which is no search. */
export const isSearch = ({
  q,
  city,
  category,
  type,
  from,
  to,
  maxPriceMinor,
  language,
  setting,
  forChildren,
  level,
}: Asked): boolean =>
  [q, city, category, type, from, to, maxPriceMinor, language, setting, forChildren, level].some(
    (part) => part !== undefined,
  );

/** People type all sorts of things into a search. What could tell who somebody is does not get into the table, and the search is still counted. */
export const worthKeeping = ({ q = '', city = '', category, type }: Asked): SearchKept => {
  return {
    words: tellsWho(q) ? '' : short(tellingWords(q).join(' ')),
    city: tellsWho(city) ? '' : short(cityNamed(city)?.name ?? tellingWords(city).join(' ')),
    kind: type ?? category ?? '',
  };
};

/** By letters: two halves of different letters are the same to the database, which takes no row twice in one go. */
const short = (text: string) => [...text].slice(0, MOST_LETTERS).join('');
const tellsWho = (typed: string) => typed.includes('@') || LONG_NUMBER.test(typed);
