'use client';
import { useState } from 'react';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { SavingForm } from '@/modules/shows/components/inline-form';
import { RulesFields } from '@/modules/shows/components/rules-fields';
import { rulesSaved } from '@/modules/shows/helpers/detail-messages';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { toRulesForm, validateRules } from '@/modules/shows/helpers/rules-form';
import type { OpenInlineForm, RulesPanelProps } from '@/modules/shows/types/components';

export const RulesPanel = (props: RulesPanelProps) => {
  const {
    event: { minAge, allAges, languages, terms },
    mayChange,
    openRequestCount,
  } = props;
  return (
    <EditablePanel
      title="Good to know"
      what="the age, the languages and the terms"
      mayChange={mayChange}
      openRequestCount={openRequestCount}
      renderForm={(inlineForm) => <ChangeRulesForm {...props} {...inlineForm} />}
    >
      <div className="border-t border-line pt-4">
        <p className="text-lg font-bold">{ageInWords(minAge)}</p>
        {minAge === null && !allAges && (
          <p className="text-mute">You have not said so. Buyers read it because no age is given.</p>
        )}
        <p className="text-mute">
          {languages.length > 0 ? `In ${languagesInWords(languages)}` : 'No language given'}
        </p>
        {terms && <p className="mt-3 break-words whitespace-pre-line">{terms}</p>}
      </div>
    </EditablePanel>
  );
};

const ChangeRulesForm = ({
  name,
  event,
  onSave,
  formRef,
  closeForm,
}: RulesPanelProps & OpenInlineForm) => {
  const [form, setForm] = useState(() => toRulesForm(event));
  const errors = validateRules(form);
  return (
    <SavingForm
      formRef={formRef}
      disabled={!hasNoErrors(errors)}
      messages={rulesSaved(name)}
      save={() => onSave(form)}
      closeForm={closeForm}
    >
      <RulesFields form={form} errors={errors} change={(part) => setForm({ ...form, ...part })} />
      <p className="text-mute">
        Whoever has a ticket already is not told. Write to them about anything that matters.
      </p>
    </SavingForm>
  );
};
