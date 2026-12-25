import { categoryOfType, EVENT_CATEGORY, EVENT_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { EventKind } from '@/modules/catalog/types/domain.js';

/** What an event is and where it is listed. The type decides the category. Without a type the category counts alone, as it did before there were types. */
export const classify = ({ type, category, suggestedType }: EventKind) => {
  if (!type) {
    return classifyWithoutType({ category, suggestedType });
  }
  if (suggestedType) {
    throw new DomainError(
      EVENT_ERROR.TYPE_AND_SUGGESTION,
      'Send a type, or a word of your own when none fits, but not both',
    );
  }
  const categoryFromType = categoryOfType(type);
  if (category && category !== categoryFromType) {
    throw new DomainError(
      EVENT_ERROR.WRONG_CATEGORY,
      `"${type}" stands under "${categoryFromType}". Leave the category out: it follows from the type`,
    );
  }
  return { type, category: categoryFromType, suggestedType: null };
};

const classifyWithoutType = ({ category, suggestedType }: Omit<EventKind, 'type'>) => {
  if (suggestedType && category && category !== EVENT_CATEGORY.OTHER) {
    throw new DomainError(
      EVENT_ERROR.WRONG_CATEGORY,
      'An event with a word of your own stands under no category. Leave the category out',
    );
  }
  return {
    type: null,
    category: category ?? EVENT_CATEGORY.OTHER,
    suggestedType: suggestedType ?? null,
  };
};

/** `allAges` is true only when somebody has said so. Without that, no youngest age just means that nobody has answered. */
export const toAgeColumns = ({
  minAge,
  allAges,
}: {
  minAge?: number | null;
  allAges?: boolean;
}) => {
  if (allAges && minAge) {
    throw new DomainError(
      EVENT_ERROR.AGE_AND_ALL_AGES,
      'Send the youngest age, or that all ages may come, but not both',
    );
  }
  return { minAge: minAge ?? null, allAges: allAges ?? false };
};
