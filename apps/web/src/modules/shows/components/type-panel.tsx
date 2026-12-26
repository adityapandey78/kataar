'use client';
import { useState } from 'react';
import { eventTypeLabel } from '@/common/helpers/event-label';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { SavingForm } from '@/modules/shows/components/inline-form';
import { TypeFields } from '@/modules/shows/components/type-fields';
import { typeSaved } from '@/modules/shows/helpers/detail-messages';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { toKindBody, toTypeForm, validateType } from '@/modules/shows/helpers/type-form';
import type { OpenInlineForm, TypePanelProps } from '@/modules/shows/types/components';

export const TypePanel = (props: TypePanelProps) => {
  const { event, mayChange, openRequestCount } = props;
  return (
    <EditablePanel
      title="What it is"
      what="what this event is"
      mayChange={mayChange}
      openRequestCount={openRequestCount}
      renderForm={(inlineForm) => <ChangeTypeForm {...props} {...inlineForm} />}
    >
      <div className="border-t border-line pt-4">
        <p className="text-lg font-bold">{event.suggestedType ?? eventTypeLabel(event)}</p>
      </div>
    </EditablePanel>
  );
};

const ChangeTypeForm = ({
  name,
  event,
  onSave,
  formRef,
  closeForm,
}: TypePanelProps & OpenInlineForm) => {
  const [form, setForm] = useState(() => toTypeForm(event));
  return (
    <SavingForm
      formRef={formRef}
      disabled={!hasNoErrors(validateType(form))}
      messages={typeSaved(name)}
      save={() => onSave(toKindBody(form))}
      closeForm={closeForm}
    >
      <TypeFields
        form={form}
        errors={{}}
        change={(part) => setForm({ ...form, ...part })}
        leaveField={() => {}}
      />
      <p className="text-mute">Tickets and prices stay as they are.</p>
    </SavingForm>
  );
};
