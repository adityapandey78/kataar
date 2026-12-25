import { LANGUAGES, MAX_LANGUAGES, MAX_TERMS } from '@kataar/shared';
import { CheckChips, Chip } from '@/common/components/check-chips';
import { Field, TextArea } from '@/common/components/field';
import { languageName } from '@/common/helpers/languages';
import type { Errors, RulesForm } from '@/modules/shows/helpers/event-form';

interface Props {
  form: RulesForm;
  errors: Errors;
  change(part: Partial<RulesForm>): void;
  leaveField?(field: string): void;
}

/** What somebody would be sorry to learn only at the gate. */
export const RulesFields = ({
  form: { minAge, allAges, languages, terms },
  errors,
  change,
  leaveField,
}: Props) => (
  <>
    <div className="grid justify-items-start gap-3">
      <Field
        label="Youngest age"
        className="max-w-32"
        inputMode="numeric"
        autoComplete="off"
        value={minAge}
        hint="Buyers read it before they pay."
        error={errors.minAge}
        onChange={(event) => change({ minAge: event.target.value, allAges: false })}
        onBlur={() => leaveField?.('minAge')}
      />
      <Chip on={allAges} onChange={() => change({ allAges: !allAges, minAge: '' })}>
        All ages may come
      </Chip>
    </div>
    <CheckChips
      legend="In which language?"
      hint={
        languages.length < MAX_LANGUAGES
          ? 'More than one is fine. For music without words, leave it empty.'
          : `${MAX_LANGUAGES} languages at most.`
      }
      options={LANGUAGES}
      chosen={languages}
      most={MAX_LANGUAGES}
      name={languageName}
      onChange={(chosen) => change({ languages: chosen })}
    />
    <TextArea
      label="Terms, optional"
      rows={4}
      value={terms}
      maxLength={MAX_TERMS}
      hint="What may be brought in, whether people may go out and come back, what happens when it rains."
      error={errors.terms}
      onChange={(event) => change({ terms: event.target.value })}
      onBlur={() => leaveField?.('terms')}
    />
  </>
);
