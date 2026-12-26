'use client';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { NothingYet } from '@/common/components/panel';
import { focusFirstError } from '@/common/helpers/focus';
import { useAction } from '@/common/hooks/use-action';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { PeopleFields } from '@/modules/shows/components/people-fields';
import { PeopleLines } from '@/modules/shows/components/people-lines';
import { peopleSaved } from '@/modules/shows/helpers/detail-messages';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import {
  setPersonPicture,
  toPeopleForm,
  validatePeople,
} from '@/modules/shows/helpers/people-form';
import { usePictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import type { OpenInlineForm, PeoplePanelProps } from '@/modules/shows/types/components';

export const PeoplePanel = (props: PeoplePanelProps) => {
  const { event, mayChange } = props;
  const hasPeople = event.performers.length + event.sponsors.length > 0;
  return (
    <EditablePanel
      title="On stage"
      what="who is on stage and who supports it"
      mayChange={mayChange}
      renderForm={(inlineForm) => <ChangePeopleForm {...props} {...inlineForm} />}
    >
      {hasPeople ? (
        <div className="border-t border-line pt-4">
          <PeopleLines {...event} />
        </div>
      ) : (
        <NothingYet title="Nobody named yet">
          {mayChange && 'People search for names. With them they find this event.'}
        </NothingYet>
      )}
    </EditablePanel>
  );
};

const ChangePeopleForm = ({
  name,
  event,
  onSave,
  formRef,
  closeForm,
}: PeoplePanelProps & OpenInlineForm) => {
  // The page asks again meanwhile, and `event` follows
  const [eventWhenOpened] = useState(event);
  const [form, setForm] = useState(() => toPeopleForm(event));
  const [hasTriedToSave, setHasTriedToSave] = useState(false);
  const pictures = usePictureUploads((key, picture) =>
    setForm((people) => setPersonPicture(people, key, picture)),
  );
  const { busy, error, run } = useAction();
  const errors = validatePeople(form);
  const isValid = hasNoErrors(errors);

  const save = async () => {
    flushSync(() => setHasTriedToSave(true));
    if (!isValid) {
      // The list may be longer than the screen
      return focusFirstError(formRef.current);
    }
    if (await run(() => onSave(form, eventWhenOpened), peopleSaved(name))) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      className="grid gap-6 border-t border-line pt-4"
      busy={busy}
      disabled={pictures.onTheWay || (hasTriedToSave && !isValid)}
      error={error}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      <PeopleFields
        people={form}
        pictures={pictures}
        errors={hasTriedToSave ? errors : {}}
        onChange={setForm}
      />
      <p className="text-mute">
        Whoever has a ticket already is not told. Write to them about anything that matters.
      </p>
    </InlineForm>
  );
};
