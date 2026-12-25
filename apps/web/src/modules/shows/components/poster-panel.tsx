'use client';
import { useState } from 'react';
import type { Picture } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { PosterField } from '@/modules/shows/components/poster-field';
import { posterSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';
import { usePictureUpload } from '@/modules/shows/hooks/use-picture-upload';

interface Props {
  event: { id: string; name: string; poster: Picture | null };
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(picture: Picture | null): Promise<unknown>;
}

/** What buyers see first of an event. It can be changed at any time, and no ticket depends on it. */
export const PosterPanel = ({ event: { id, name, poster }, mayChange, asked, onSave }: Props) => {
  const [changing, setChanging] = useState(false);
  const [picture, setPicture] = useState(poster);
  const upload = usePictureUpload(setPicture);
  const { busy, error, run, clearError } = useAction();
  const open = () => {
    setPicture(poster);
    setChanging(true);
  };
  const { form, opener } = useInPlace(changing, { asked, open });

  if (!changing) {
    return (
      <Panel
        title="Poster"
        aside={mayChange && <ChangeButton ref={opener} what="the poster" onClick={open} />}
      >
        {poster ? (
          <p className="border-t border-line pt-4">
            Your own picture. It also stands on links to this event that people share.
          </p>
        ) : (
          <NothingYet title="Drawn by us">
            {mayChange && 'With your own picture people see at once what they come for.'}
          </NothingYet>
        )}
      </Panel>
    );
  }

  const close = () => {
    upload.stop();
    clearError();
    setChanging(false);
  };
  return (
    <Panel title="Poster">
      <form
        ref={form}
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          if (await run(() => onSave(picture), posterSaved(name))) {
            close();
          }
        }}
      >
        <PosterField
          seed={id}
          name={name}
          picture={picture}
          upload={upload}
          onTakeAway={() => setPicture(null)}
        />
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel
          busy={busy}
          disabled={upload.progress !== null || picture?.id === poster?.id}
          onCancel={close}
        />
      </form>
    </Panel>
  );
};
