'use client';
import { useState } from 'react';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { SavingForm } from '@/modules/shows/components/inline-form';
import { VisitFields } from '@/modules/shows/components/visit-fields';
import { VisitSummary } from '@/modules/shows/components/visit-summary';
import { visitSaved } from '@/modules/shows/helpers/detail-messages';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { toVisitBody, toVisitForm, validateVisit } from '@/modules/shows/helpers/visit-form';
import type { OpenInlineForm, VisitPanelProps } from '@/modules/shows/types/components';

export const VisitPanel = (props: VisitPanelProps) => {
  const { event, mayChange, openRequestCount } = props;
  return (
    <EditablePanel
      title="For your visitors"
      what="what your visitors have to know"
      mayChange={mayChange}
      openRequestCount={openRequestCount}
      renderForm={(inlineForm) => <ChangeVisitForm {...props} {...inlineForm} />}
    >
      <div className="border-t border-line pt-4">
        <VisitSummary event={event} />
      </div>
    </EditablePanel>
  );
};

const ChangeVisitForm = ({
  name,
  event,
  onSave,
  formRef,
  closeForm,
}: VisitPanelProps & OpenInlineForm) => {
  const [form, setForm] = useState(() => toVisitForm(event));
  const errors = validateVisit(form, event);
  return (
    <SavingForm
      formRef={formRef}
      className="grid gap-6 border-t border-line pt-4"
      disabled={!hasNoErrors(errors)}
      messages={visitSaved(name)}
      save={() => onSave(toVisitBody(form, event))}
      closeForm={closeForm}
    >
      <VisitFields
        event={event}
        form={form}
        errors={errors}
        change={(part) => setForm({ ...form, ...part })}
      />
      <p className="text-mute">
        Whoever has a ticket already is not told. Write to them about anything that matters.
      </p>
    </SavingForm>
  );
};
