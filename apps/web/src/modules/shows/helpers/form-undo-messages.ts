import { CURRENCY } from '@/common/constants/currency';
import { MOOD } from '@/common/constants/moods';
import { formatMoney, capitalize } from '@/common/helpers/format';
import type { ToastContent } from '@/common/types/helpers';
import type { PersonWord } from '@/modules/shows/constants/form';
import { UNDO_IS_AT_TOP, undoInForm } from '@/modules/shows/helpers/message-parts';
import { priceToMinor } from '@/modules/shows/helpers/price';

const removedFromForm = (name: string, putBack: () => void): ToastContent => {
  const text = `Removed: ${name}`;
  return {
    text,
    screenReaderText: `${text}. ${UNDO_IS_AT_TOP}`,
    icon: MOOD.FAREWELL,
    action: undoInForm(putBack, {
      text: 'It is back',
      screenReaderText: `${capitalize(name)} is back`,
    }),
  };
};

export const sectionRemoved = (typedName: string, number: number, putBack: () => void) =>
  removedFromForm(typedName.trim() || `section ${number}`, putBack);

export const personRemoved = (
  what: PersonWord,
  typedName: string,
  number: number,
  putBack: () => void,
) => removedFromForm(typedName.trim() || `${what} ${number}`, putBack);

/** `date` as in "Sat 23 Jan". */
export const dateRemoved = (date: string, putBack: () => void): ToastContent => {
  const text = `${date} is taken out`;
  return {
    text,
    screenReaderText: `${text}. ${UNDO_IS_AT_TOP}`,
    icon: MOOD.FAREWELL,
    action: undoInForm(putBack, { text: `${date} is back` }),
  };
};

/** `typedPrice` may be no price. */
export const samePriceSet = (
  typedPrice: string,
  sectionCount: number,
  putBack: () => void,
): ToastContent => {
  const priceMinor = priceToMinor(typedPrice);
  const action = undoInForm(putBack, { text: 'The prices are as they were' });
  if (priceMinor === null) {
    return {
      text: `Same price for all ${sectionCount} sections`,
      screenReaderText: `Every section has the same price now. ${UNDO_IS_AT_TOP}`,
      action,
    };
  }
  const amount = formatMoney(priceMinor, CURRENCY);
  return {
    text: `${amount} for all ${sectionCount} sections`,
    screenReaderText: `Every section now costs ${amount}. ${UNDO_IS_AT_TOP}`,
    action,
  };
};
