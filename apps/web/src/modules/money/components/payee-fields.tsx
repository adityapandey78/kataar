import { BUSINESS_TYPES } from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import {
  type BankForm,
  BUSINESS_NAMES,
  type PayeeForm,
  type Problems,
} from '@/modules/money/helpers/payee-form';

const BUSINESS_OPTIONS = BUSINESS_TYPES.map((value) => ({ value, label: BUSINESS_NAMES[value] }));
/** These are nobody's business but the bank's: the browser is not to remember or correct them. */
const PRIVATE = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false } as const;

interface Props<T> {
  form: T;
  problems: Problems<T>;
  change(part: Partial<T>): void;
}

export const WhoFields = ({ form, problems, change }: Props<PayeeForm>) => {
  return (
    <>
      <Select
        label="Business type"
        value={form.businessType}
        options={BUSINESS_OPTIONS}
        searchable={false}
        placeholder="Choose one"
        error={problems.businessType}
        onChange={(businessType) => change({ businessType })}
      />
      <Field
        label="Legal name"
        hint="Exactly as on the PAN card."
        maxLength={200}
        value={form.legalName}
        error={problems.legalName}
        {...PRIVATE}
        onChange={(event) => change({ legalName: event.target.value })}
      />
      <Field
        label="PAN"
        className="uppercase"
        autoCapitalize="characters"
        maxLength={14}
        value={form.pan}
        error={problems.pan}
        {...PRIVATE}
        onChange={(event) => change({ pan: event.target.value })}
      />
    </>
  );
};

export const BankFields = ({ form, problems, change }: Props<BankForm>) => {
  return (
    <>
      <Field
        label="Account holder"
        hint="As the bank has it."
        maxLength={120}
        value={form.holderName}
        error={problems.holderName}
        {...PRIVATE}
        onChange={(event) => change({ holderName: event.target.value })}
      />
      <Field
        label="Account number"
        maxLength={30}
        value={form.accountNumber}
        error={problems.accountNumber}
        {...PRIVATE}
        onChange={(event) => change({ accountNumber: event.target.value })}
      />
      <Field
        label="Account number again"
        maxLength={30}
        value={form.accountAgain}
        error={problems.accountAgain}
        {...PRIVATE}
        onChange={(event) => change({ accountAgain: event.target.value })}
      />
      <Field
        label="IFSC"
        className="uppercase"
        autoCapitalize="characters"
        hint="On your cheque book, or in your bank's app."
        maxLength={16}
        value={form.ifsc}
        error={problems.ifsc}
        {...PRIVATE}
        onChange={(event) => change({ ifsc: event.target.value })}
      />
    </>
  );
};
