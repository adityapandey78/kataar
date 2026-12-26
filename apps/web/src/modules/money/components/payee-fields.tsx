import { BUSINESS_TYPES } from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import {
  type BankForm,
  BUSINESS_TYPE_NAMES,
  type PayeeForm,
} from '@/modules/money/helpers/payee-form';
import type { PayeeFieldsProps } from '@/modules/money/types/components';

const BUSINESS_OPTIONS = BUSINESS_TYPES.map((value) => ({
  value,
  label: BUSINESS_TYPE_NAMES[value],
}));
/** These are nobody's business but the bank's: the browser is not to remember or correct them. */
const PRIVATE_FIELD = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false } as const;

export const BusinessFields = ({ form, errors, onChange }: PayeeFieldsProps<PayeeForm>) => {
  return (
    <>
      <Select
        label="Business type"
        value={form.businessType}
        options={BUSINESS_OPTIONS}
        searchable={false}
        placeholder="Choose one"
        error={errors.businessType}
        onChange={(businessType) => onChange({ businessType })}
      />
      <Field
        label="Legal name"
        hint="Exactly as on the PAN card."
        maxLength={200}
        value={form.legalName}
        error={errors.legalName}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ legalName: event.target.value })}
      />
      <Field
        label="PAN"
        className="uppercase"
        autoCapitalize="characters"
        maxLength={14}
        value={form.pan}
        error={errors.pan}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ pan: event.target.value })}
      />
    </>
  );
};

export const BankFields = ({ form, errors, onChange }: PayeeFieldsProps<BankForm>) => {
  return (
    <>
      <Field
        label="Account holder"
        hint="As the bank has it."
        maxLength={120}
        value={form.holderName}
        error={errors.holderName}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ holderName: event.target.value })}
      />
      <Field
        label="Account number"
        maxLength={30}
        value={form.accountNumber}
        error={errors.accountNumber}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ accountNumber: event.target.value })}
      />
      <Field
        label="Account number again"
        maxLength={30}
        value={form.accountAgain}
        error={errors.accountAgain}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ accountAgain: event.target.value })}
      />
      <Field
        label="IFSC"
        className="uppercase"
        autoCapitalize="characters"
        hint="On your cheque book, or in your bank's app."
        maxLength={16}
        value={form.ifsc}
        error={errors.ifsc}
        {...PRIVATE_FIELD}
        onChange={(event) => onChange({ ifsc: event.target.value })}
      />
    </>
  );
};
