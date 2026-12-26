import {
  ACCOUNT_NUMBER_PATTERN,
  BUSINESS_TYPE,
  BUSINESS_TYPES,
  type BusinessType,
  IFSC_PATTERN,
  PAN_PATTERN,
} from '@kataar/shared';
import type { FieldErrors } from '@/modules/money/types/helpers';
import type { BankDetails, Payee } from '@/modules/money/types/services';

export const EMPTY_BANK = { holderName: '', accountNumber: '', accountAgain: '', ifsc: '' };
export const EMPTY_PAYEE = { ...EMPTY_BANK, businessType: '', legalName: '', pan: '' };
export type BankForm = typeof EMPTY_BANK;
export type PayeeForm = typeof EMPTY_PAYEE;

export const BUSINESS_TYPE_NAMES: Readonly<Record<BusinessType, string>> = {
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
const normalizeCode = (typed: string) => typed.replace(/\s/g, '').toUpperCase();
const keepErrors = <T>(checks: Record<string, string | false>) =>
  Object.fromEntries(Object.entries(checks).filter(([, error]) => error)) as FieldErrors<T>;

export const validateBank = ({
  holderName,
  accountNumber,
  accountAgain,
  ifsc,
}: BankForm): FieldErrors<BankForm> =>
  keepErrors({
    holderName: holderName.trim().length < 3 && 'Type the name the account is under.',
    accountNumber:
      !ACCOUNT_NUMBER_PATTERN.test(normalizeCode(accountNumber)) &&
      'An account number has 5 to 20 digits or letters.',
    accountAgain:
      normalizeCode(accountNumber) !== normalizeCode(accountAgain) &&
      'The two account numbers are different.',
    ifsc: !IFSC_PATTERN.test(normalizeCode(ifsc)) && 'An IFSC looks like HDFC0001234.',
  });

export const validatePayee = (form: PayeeForm): FieldErrors<PayeeForm> => ({
  ...keepErrors<PayeeForm>({
    businessType:
      !(BUSINESS_TYPES as readonly string[]).includes(form.businessType) &&
      'Choose the type of business.',
    legalName: form.legalName.trim().length < 3 && 'Type the name on the PAN card.',
    pan: !PAN_PATTERN.test(normalizeCode(form.pan)) && 'A PAN looks like ABCDE1234F.',
  }),
  ...validateBank(form),
});

export const toBankDetails = ({ holderName, accountNumber, ifsc }: BankForm): BankDetails => ({
  holderName: holderName.trim(),
  accountNumber: normalizeCode(accountNumber),
  ifsc: normalizeCode(ifsc),
});
export const toPayee = (form: PayeeForm): Payee => ({
  ...toBankDetails(form),
  legalName: form.legalName.trim(),
  businessType: form.businessType as BusinessType,
  pan: normalizeCode(form.pan),
});
