'use client';
import { useState } from 'react';
import { NothingYet } from '@/common/components/panel';
import { useAction } from '@/common/hooks/use-action';
import { AboutField } from '@/modules/shows/components/about-field';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { descriptionSaved } from '@/modules/shows/helpers/detail-messages';
import { descriptionError } from '@/modules/shows/helpers/event-errors';
import type { AboutPanelProps, OpenInlineForm } from '@/modules/shows/types/components';

export const AboutPanel = (props: AboutPanelProps) => {
  const { text, mayChange, openRequestCount } = props;
  return (
    <EditablePanel
      title="About"
      what="what buyers read about this event"
      mayChange={mayChange}
      openRequestCount={openRequestCount}
      renderForm={(inlineForm) => <AboutForm {...props} {...inlineForm} />}
    >
      {text ? (
        <p className="border-t border-line pt-4 break-words whitespace-pre-line">{text}</p>
      ) : (
        <NothingYet title="No description yet">
          {mayChange && 'A few lines help people decide.'}
        </NothingYet>
      )}
    </EditablePanel>
  );
};

const AboutForm = ({
  name,
  text,
  onSave,
  formRef,
  closeForm,
}: AboutPanelProps & OpenInlineForm) => {
  const [typedText, setTypedText] = useState(text ?? '');
  const { busy, error, run } = useAction();
  const problem = descriptionError(typedText);
  const save = async () => {
    if (await run(() => onSave(typedText), descriptionSaved(name))) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      busy={busy}
      disabled={problem !== null}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      <AboutField value={typedText} error={problem ?? error} onChange={setTypedText} />
    </InlineForm>
  );
};
