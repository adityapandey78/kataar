import { categoryOfType, EVENT_CATEGORY, type EventKind } from '@kataar/shared';
import { SOMETHING_ELSE } from '@/modules/shows/helpers/type-choice';
import type { Errors, KindBody, TypeForm } from '@/modules/shows/types/helpers';
import type { Setup } from '@/modules/shows/types/services';

/** Nothing is chosen for an event that was made before there were types. */
export const toTypeForm = ({
  type,
  suggestedType,
}: Pick<Setup, 'type' | 'suggestedType'>): TypeForm => ({
  type: type ?? (suggestedType ? SOMETHING_ELSE : ''),
  ownType: suggestedType ?? '',
});

export const validateType = ({ type, ownType }: TypeForm): Errors => {
  if (!type) {
    return { type: 'Choose what it is, so buyers can find it.' };
  }
  if (type === SOMETHING_ELSE && !ownType.trim()) {
    return { ownType: 'Tell us in a word or two what it is.' };
  }
  return {};
};

export const getEventKind = ({ type }: Pick<TypeForm, 'type'>): EventKind =>
  type && type !== SOMETHING_ELSE
    ? { type, category: categoryOfType(type) }
    : { type: null, category: EVENT_CATEGORY.OTHER };

/** Only for a form without errors. */
export const toKindBody = ({ type, ownType }: TypeForm): KindBody =>
  type && type !== SOMETHING_ELSE ? { type } : { suggestedType: ownType.trim() };
