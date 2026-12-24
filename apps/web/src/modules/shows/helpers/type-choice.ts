import { categoryOfType, EVENT_TYPES, type EventCategory, type EventType, SECOND_CATEGORY } from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { TYPES } from '@/common/constants/event-types';
import { categoryOf } from '@/common/helpers/event-label';
import { type Option, plain } from '@/common/helpers/listbox';
import { TYPE_WORDS } from '@/modules/shows/constants/type-words';

/** For an event that none of our types fits. Its organizer then says what it is. */
export const SOMETHING_ELSE = 'something-else';
export type TypeChoice = EventType | typeof SOMETHING_ELSE | '';

/** What the organizer reads for it. */
export function choiceLabel(type: TypeChoice): string | null {
  switch (type) {
    case '':
      return null;
    case SOMETHING_ELSE:
      return 'Something else';
    default:
      return TYPES[type].many;
  }
}

/** Where buyers find it: "Festivals and Dance". */
export function placesOf({ type, category }: { type: EventType | null; category: EventCategory }): string {
  const second = type && SECOND_CATEGORY[type];
  return [category, ...(second ? [second] : [])].map((place) => categoryOf(place).many).join(' and ');
}

/** What buyers will read on it. A word of the organizer's own is only for us. */
export const typeLabel = (type: TypeChoice): string => type && (type === SOMETHING_ELSE ? CATEGORIES.other : TYPES[type]).one;

const wordsOf = (text: string) => plain(text).replaceAll(/['’]/g, '').split(/[\s-]+/);

const CHOICES = EVENT_TYPES.map((type) => {
  const { one, many } = TYPES[type];
  const { words, tells } = TYPE_WORDS[type];
  const category = categoryOfType(type);
  const places = placesOf({ type, category });
  return {
    option: { value: type, label: many, note: tells ? `In ${places}. ${tells}` : `In ${places}` },
    phrases: [many, one, ...words.split(', ')].map(wordsOf),
    category: wordsOf(CATEGORIES[category].many),
  };
});

/** 0: it is the phrase. 1: the phrase begins with it. 2: a later word of it does. Spaces and hyphens do not count, so "standup" finds "stand-up". */
function distance(phrase: string[], typed: string): number {
  const at = phrase.findIndex((_, i) => phrase.slice(i).join('').startsWith(typed));
  if (at !== 0) return at === -1 ? Infinity : 2;
  return phrase.join('') === typed ? 0 : 1;
}
const BY_CATEGORY = 3;

/** What fits what was typed, the closest first, and always a way out. */
export function typesFor(typed: string): Option[] {
  const wanted = wordsOf(typed).join('');
  const found = CHOICES.map(({ option, phrases, category }) => ({
    option,
    far: Math.min(...phrases.map((phrase) => distance(phrase, wanted)), distance(category, wanted) < Infinity ? BY_CATEGORY : Infinity),
  })).filter(({ far }) => far < Infinity);
  // Without a word they stay in the order of the categories
  const options = (wanted ? found.toSorted((a, b) => a.far - b.far) : found).map(({ option }) => option);
  const none = options.length === 0;
  return [...options, { value: SOMETHING_ELSE, label: choiceLabel(SOMETHING_ELSE)!, ...(none && { note: `Nothing fits "${typed.trim()}". Try another word, or tell us what it is.` }) }];
}
