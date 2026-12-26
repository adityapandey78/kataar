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
import { findCategory } from '@/common/helpers/event-label';
import type { Option } from '@/common/types/helpers';

export const SOMETHING_ELSE = 'something-else';
export type TypeChoice = EventType | typeof SOMETHING_ELSE | '';

export const typeChoiceLabel = (type: TypeChoice): string | null => {
  switch (type) {
    case '':
      return null;
    case SOMETHING_ELSE:
      return 'Something else';
    default:
      return TYPE_NAMES[type].many;
  }
};

export const listExploreCategories = ({
  type,
  category,
}: {
  type: EventType | null;
  category: EventCategory;
}): string[] => {
  const second = type && SECOND_CATEGORY[type];
  return [category, ...(second ? [second] : [])].map((slug) => findCategory(slug).many);
};

/** Outdoor activities need a level and a plan for bad weather. */
export const listCurrentExploreCategories = (
  event: { type: EventType | null; category: EventCategory } & Pick<Visit, 'level' | 'weather'>,
): string[] =>
  listExploreCategories(event).filter(
    (place) => place !== CATEGORIES.outdoors.many || isUnderOutdoors(event),
  );

/** A word of the organizer's own is only for us, not for buyers. */
export const typeLabel = (type: TypeChoice): string =>
  type && (type === SOMETHING_ELSE ? CATEGORIES.other : TYPE_NAMES[type]).one;

const TYPE_CHOICES = EVENT_TYPES.map((type) => {
  const { tells } = TYPE_WORDS[type];
  const category = categoryOfType(type);
  const places = listExploreCategories({ type, category }).join(' and ');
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

/** A type that fits only by its category comes after every type that fits by a phrase of its own. */
const CATEGORY_MATCH_RANK = 3;

export const findTypeOptions = (typed: string): Option[] => {
  const typedWords = wordsOf(typed).join('');
  const found = TYPE_CHOICES.map(({ option, phrases, category }) => ({
    option,
    rank: Math.min(
      ...phrases.map((phrase) => matchRank(phrase, typedWords)),
      matchRank(category, typedWords) < Infinity ? CATEGORY_MATCH_RANK : Infinity,
    ),
  })).filter(({ rank }) => rank < Infinity);
  // Without a word they stay in the order of the categories
  const options = (typedWords ? found.toSorted((a, b) => a.rank - b.rank) : found).map(
    ({ option }) => option,
  );
  return [
    ...options,
    {
      value: SOMETHING_ELSE,
      label: typeChoiceLabel(SOMETHING_ELSE)!,
      ...(options.length === 0 && {
        note: `Nothing fits "${typed.trim()}". Try another word, or tell us what it is.`,
      }),
    },
  ];
};
