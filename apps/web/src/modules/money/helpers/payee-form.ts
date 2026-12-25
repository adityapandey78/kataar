import {
  ACCOUNT_NUMBER_PATTERN,
  BUSINESS_TYPE,
  BUSINESS_TYPES,
  type BusinessType,
  IFSC_PATTERN,
  PAN_PATTERN,
} from '@kataar/shared';
import type { Bank, Payee } from '@/modules/money/services/payouts-api';

export const EMPTY_BANK = { holderName: '', accountNumber: '', accountAgain: '', ifsc: '' };
export const EMPTY_PAYEE = { ...EMPTY_BANK, businessType: '', legalName: '', pan: '' };
export type BankForm = typeof EMPTY_BANK;
export type PayeeForm = typeof EMPTY_PAYEE;
export type Problems<T> = Partial<Record<keyof T, string>>;

export const BUSINESS_NAMES: Readonly<Record<BusinessType, string>> = {
  [BUSINESS_TYPE.INDIVIDUAL]: 'One person',
  [BUSINESS_TYPE.PROPRIETORSHIP]: 'Proprietorship',
  [BUSINESS_TYPE.PARTNERSHIP]: 'Partnership',
  [BUSINESS_TYPE.LLP]: 'LLP',
  [BUSINESS_TYPE.PRIVATE_LIMITED]: 'Private limited company',
  [BUSINESS_TYPE.PUBLIC_LIMITED]: 'Public limited company',
  [BUSINESS_TYPE.TRUST]: 'Trust',
  [BUSINESS_TYPE.SOCIETY]: 'Society',
  [BUSINESS_TYPE.NGO]: 'NGO',
  [BUSINESS_TYPE.EDUCATIONAL_INSTITUTES]: 'School or college',
  [BUSINESS_TYPE.NOT_YET_REGISTERED]: 'Not registered yet',
  [BUSINESS_TYPE.OTHER]: 'Something else',
};

/** As the API reads them: spaces and small letters do not matter. */
const code = (typed: string) => typed.replace(/\s/g, '').toUpperCase();
/** Leaves out what is fine. */
const found = <T>(problems: Record<string, string | false>) =>
  Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem)) as Problems<T>;

export const bankProblems = ({
  holderName,
  accountNumber,
  accountAgain,
  ifsc,
}: BankForm): Problems<BankForm> =>
  found({
    holderName: holderName.trim().length < 3 && 'Type the name the account is under.',
    accountNumber:
      !ACCOUNT_NUMBER_PATTERN.test(code(accountNumber)) &&
      'An account number has 5 to 20 digits or letters.',
    accountAgain:
      code(accountNumber) !== code(accountAgain) && 'The two account numbers are different.',
    ifsc: !IFSC_PATTERN.test(code(ifsc)) && 'An IFSC looks like HDFC0001234.',
  });

export const payeeProblems = (form: PayeeForm): Problems<PayeeForm> => ({
  ...found<PayeeForm>({
    businessType:
      !(BUSINESS_TYPES as readonly string[]).includes(form.businessType) &&
      'Choose the type of business.',
    legalName: form.legalName.trim().length < 3 && 'Type the name on the PAN card.',
    pan: !PAN_PATTERN.test(code(form.pan)) && 'A PAN looks like ABCDE1234F.',
  }),
  ...bankProblems(form),
});

export const bankOf = ({ holderName, accountNumber, ifsc }: BankForm): Bank => ({
  holderName: holderName.trim(),
  accountNumber: code(accountNumber),
  ifsc: code(ifsc),
});
export const payeeOf = (form: PayeeForm): Payee => ({
  ...bankOf(form),
  legalName: form.legalName.trim(),
  businessType: form.businessType as BusinessType,
  pan: code(form.pan),
});
