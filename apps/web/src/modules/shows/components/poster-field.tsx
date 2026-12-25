'use client';
import { useId, useState } from 'react';
import { type Picture, PICTURE_TYPES } from '@kataar/shared';
import { Beneath } from '@/common/components/field';
import { Cross, Trash } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { TextButton } from '@/common/components/text-button';
import { isSmall, SHARP_FROM } from '@/common/helpers/poster-fit';
import type { PictureUpload } from '@/modules/shows/hooks/use-picture-upload';
import type { Progress } from '@/modules/shows/services/pictures-api';

interface Props {
  label?: string;
  /** Left out: what a poster has to be like. */
  hint?: string;
  /** What the poster is drawn from without a picture. */
  seed: string;
  /** Left out: nothing is printed on the drawing. */
  name?: string;
  picture: Picture | null;
  upload: PictureUpload;
  onTakeAway(): void;
}

/** The poster as it is, and the way to an own one: chosen, or dropped on it. */
export function PosterField({ label = 'Poster, optional', hint, seed, name, picture, upload: { progress, error, send, stop }, onTakeAway }: Props) {
  const id = useId();
  const [over, setOver] = useState(false);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <div className="picture-field" data-over={over || undefined} data-wrong={error ? '' : undefined}>
        <Poster seed={seed} name={name} picture={picture} className="aspect-[4/5] w-20 shrink-0" />
        <div className="min-w-0 grow">
          {progress ? (
            <Underway {...progress} />
          ) : (
            <>
              <p className="font-bold underline underline-offset-3">{picture ? 'Choose another picture' : 'Choose a picture'}</p>
              <p className="text-mute max-lg:hidden">or drop it here</p>
            </>
          )}
        </div>
        {!progress && (
          <input
            id={id}
            type="file"
            accept={PICTURE_TYPES.join()}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-note`}
            title=""
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            onDragEnter={() => setOver(true)}
            onDragLeave={() => setOver(false)}
            onDrop={() => setOver(false)}
            onChange={({ target }) => {
              const [file] = target.files ?? [];
              // The same file can be chosen again
              target.value = '';
              if (file) void send(file);
            }}
          />
        )}
      </div>
      <Beneath id={`${id}-note`} error={error} hint={hint ?? <Hint picture={picture} />} />
      {progress ? (
        <TextButton onClick={stop}>
          <Cross />
          Stop
        </TextButton>
      ) : (
        picture && (
          <TextButton
            onClick={() => {
              stop();
              onTakeAway();
            }}
          >
            <Trash />
            Take the picture away
          </TextButton>
        )
      )}
    </div>
  );
}

const Hint = ({ picture }: { picture: Picture | null }) => (
  <p>
    {picture && isSmall(picture)
      ? `This picture is small, so buyers see it at its own size. From ${SHARP_FROM} pixels on the short side it can fill the poster.`
      : 'JPEG, PNG or WebP, up to 10 MB. Upright, 4 to 5, looks best. Without one we draw a poster for you.'}
  </p>
);

function Underway(progress: Progress) {
  const share = progress.step === 'sending' ? progress.share : 1;
  return (
    <>
      <p className="figures font-bold">
        <output>{progress.step === 'sending' ? 'Sending your picture' : 'Checking your picture'}</output>
        {progress.step === 'sending' && <span aria-hidden>{` ${Math.round(share * 100)}%`}</span>}
      </p>
      <div aria-hidden className="picture-share">
        <div style={{ transform: `scaleX(${share})` }} />
      </div>
    </>
  );
}
