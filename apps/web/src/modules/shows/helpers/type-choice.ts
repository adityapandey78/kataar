import {
  categoryOfType,
  matchRank,
  EVENT_TYPES,
  type EventCategory,
  type EventType,
  isUnderOutdoors,
  phrasesOf,
  SECOND_CATEGORY,
  TYPE_NAMES,
  TYPE_WORDS,
  type Visit,
  wordsOf,
} from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { categoryOf } from '@/common/helpers/event-label';
import type { Option } from '@/common/types/helpers';

/** For an event that none of our types fits. Its organizer then says what it is. */
export const SOMETHING_ELSE = 'something-else';
export type TypeChoice = EventType | typeof SOMETHING_ELSE | '';

/** What the organizer reads for it. */
export const choiceLabel = (type: TypeChoice): string | null => {
  switch (type) {
    case '':
      return null;
    case SOMETHING_ELSE:
      return 'Something else';
    default:
      return TYPE_NAMES[type].many;
  }
};

/** Where buyers look for it: Festivals, and Dance. */
export const placesOf = ({
  type,
  category,
}: {
  type: EventType | null;
  category: EventCategory;
}): string[] => {
  const second = type && SECOND_CATEGORY[type];
  return [category, ...(second ? [second] : [])].map((place) => categoryOf(place).many);
};

/** Where they find it as it is. The page of outings asks for two answers. */
export const standsIn = (
  event: { type: EventType | null; category: EventCategory } & Pick<Visit, 'level' | 'weather'>,
): string[] =>
  placesOf(event).filter((place) => place !== CATEGORIES.outdoors.many || isUnderOutdoors(event));

/** What buyers will read on it. A word of the organizer's own is only for us. */
export const typeLabel = (type: TypeChoice): string =>
  type && (type === SOMETHING_ELSE ? CATEGORIES.other : TYPE_NAMES[type]).one;

const CHOICES = EVENT_TYPES.map((type) => {
  const { tells } = TYPE_WORDS[type];
  const category = categoryOfType(type);
  const places = placesOf({ type, category }).join(' and ');
  return {
    option: {
      value: type,
      label: TYPE_NAMES[type].many,
      note: tells ? `In ${places}. ${tells}` : `In ${places}`,
    },
    phrases: phrasesOf(type),
    category: wordsOf(CATEGORIES[category].many),
  };
});

/** Behind every phrase of its own. */
const BY_CATEGORY = 3;

/** What fits what was typed, the closest first, and always a way out. */
export const typesFor = (typed: string): Option[] => {
  const wanted = wordsOf(typed).join('');
  const found = CHOICES.map(({ option, phrases, category }) => ({
    option,
    far: Math.min(
      ...phrases.map((phrase) => matchRank(phrase, wanted)),
      matchRank(category, wanted) < Infinity ? BY_CATEGORY : Infinity,
    ),
  })).filter(({ far }) => far < Infinity);
  // Without a word they stay in the order of the categories
  const options = (wanted ? found.toSorted((a, b) => a.far - b.far) : found).map(
    ({ option }) => option,
  );
  const none = options.length === 0;
  return [
    ...options,
    {
      value: SOMETHING_ELSE,
      label: choiceLabel(SOMETHING_ELSE)!,
      ...(none && {
        note: `Nothing fits "${typed.trim()}". Try another word, or tell us what it is.`,
      }),
    },
  ];
};
