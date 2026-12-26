'use client';
import { useState } from 'react';
import { NothingYet } from '@/common/components/panel';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { SavingForm } from '@/modules/shows/components/inline-form';
import { PosterField } from '@/modules/shows/components/poster-field';
import { posterSaved } from '@/modules/shows/helpers/detail-messages';
import { usePictureUpload } from '@/modules/shows/hooks/use-picture-upload';
import type { OpenInlineForm, PosterPanelProps } from '@/modules/shows/types/components';

export const PosterPanel = (props: PosterPanelProps) => {
  const { event, mayChange, openRequestCount } = props;
  return (
    <EditablePanel
      title="Poster"
      what="the poster"
      mayChange={mayChange}
      openRequestCount={openRequestCount}
      renderForm={(inlineForm) => <PosterForm {...props} {...inlineForm} />}
    >
      {event.poster ? (
        <p className="border-t border-line pt-4">
          Your own picture. It also stands on links to this event that people share.
        </p>
      ) : (
        <NothingYet title="Drawn by us">
          {mayChange && 'With your own picture people see at once what they come for.'}
        </NothingYet>
      )}
    </EditablePanel>
  );
};

const PosterForm = ({
  event: { id, name, poster },
  onSave,
  formRef,
  closeForm,
}: PosterPanelProps & OpenInlineForm) => {
  const [picture, setPicture] = useState(poster);
  const upload = usePictureUpload(setPicture);
  const isUnchanged = picture?.id === poster?.id;
  return (
    <SavingForm
      formRef={formRef}
      disabled={upload.progress !== null || isUnchanged}
      messages={posterSaved(name)}
      save={() => onSave(picture)}
      closeForm={closeForm}
    >
      <PosterField
        seed={id}
        name={name}
        picture={picture}
        upload={upload}
        onRemove={() => setPicture(null)}
      />
    </SavingForm>
  );
};
