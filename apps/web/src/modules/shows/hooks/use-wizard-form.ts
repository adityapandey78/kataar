'use client';
import { useState } from 'react';
import { setPersonPicture } from '@/modules/shows/helpers/people-form';
import { usePictureUpload, usePictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import { useVideoUpload } from '@/modules/shows/hooks/use-video-upload';
import type { EventForm, PeopleForm } from '@/modules/shows/types/helpers';
import type { StepProps } from '@/modules/shows/types/shows';

export const useWizardForm = (initial: EventForm) => {
  const [form, setForm] = useState(initial);
  const change: StepProps['change'] = (part) =>
    setForm((current) => ({ ...current, ...(typeof part === 'function' ? part(current) : part) }));
  const changePeople = (edit: (people: PeopleForm) => PeopleForm) =>
    change((current) => ({ people: edit(current.people) }));

  const posterUpload = usePictureUpload((poster) => change({ poster }));
  const videoUpload = useVideoUpload((video) => change({ video }));
  const personPictures = usePictureUploads((personKey, picture) =>
    changePeople((people) => setPersonPicture(people, personKey, picture)),
  );
  return {
    form,
    setForm,
    change,
    changePeople,
    posterUpload,
    videoUpload,
    personPictures,
    isChanged: JSON.stringify(form) !== JSON.stringify(initial),
    isUploading:
      posterUpload.progress !== null || videoUpload.progress !== null || personPictures.onTheWay,
  };
};
