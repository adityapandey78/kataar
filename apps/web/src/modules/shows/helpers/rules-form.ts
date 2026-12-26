import { MAX_AGE, MAX_TERMS } from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { BuyerRules, Errors, RulesForm } from '@/modules/shows/types/helpers';

export const toRulesForm = ({ minAge, allAges, languages, terms }: BuyerRules): RulesForm => ({
  minAge: minAge === null ? '' : String(minAge),
  allAges,
  languages,
  terms: terms ?? '',
});

export const validateRules = ({ minAge, terms }: RulesForm): Errors => {
  const errors: Errors = {};
  if (minAge.trim() && !parseWholeNumber(minAge, MAX_AGE)) {
    errors.minAge = `Use a number from 1 to ${MAX_AGE}.`;
  }
  if (terms.trim().length > MAX_TERMS) {
    errors.terms = `Use at most ${formatCount(MAX_TERMS)} characters.`;
  }
  return errors;
};

/** Only for a form without errors. */
export const toRulesBody = ({ minAge, allAges, languages, terms }: RulesForm) => ({
  minAge: parseWholeNumber(minAge, MAX_AGE),
  allAges,
  languages,
  terms: terms.trim() || null,
});
