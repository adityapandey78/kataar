'use client';
import { type ReactNode, useId, useState } from 'react';
import { Beneath } from '@/common/components/field';
import { Cross } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { UPLOAD_STEP } from '@/common/constants/progress';
import type { FileUpload } from '@/common/hooks/use-file-upload';
import type { Progress } from '@/common/services/send-file';

interface Props {
  label: string;
  /** "Choose a video" */
  choose: string;
  /** Media types, as in `accept`. */
  types: readonly string[];
  hint: ReactNode;
  upload: FileUpload;
  doing: Record<Progress['step'], string>;
  /** As it is now, to stand beside the words. */
  children?: ReactNode;
  /** What else can be done with it, while nothing is on its way. */
  aside?: ReactNode;
}

/** A file that is chosen, or dropped on it, and how far it is. */
export const FileField = ({
  label,
  choose,
  types,
  hint,
  upload: { progress, error, send, stop },
  doing,
  children,
  aside,
}: Props) => {
  const id = useId();
  const [over, setOver] = useState(false);
  const share = progress?.step === UPLOAD_STEP.SENDING ? progress.share : 1;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <div
        className={`picture-field ${children ? '' : 'min-h-20 !px-5'}`}
        data-over={over || undefined}
        data-wrong={error ? '' : undefined}
      >
        {children}
        <div className="min-w-0 grow">
          {progress ? (
            <>
              <p className="figures font-bold">
                <output>{doing[progress.step]}</output>
                {progress.step === UPLOAD_STEP.SENDING && (
                  <span aria-hidden>{` ${Math.round(share * 100)}%`}</span>
                )}
              </p>
              <div aria-hidden className="picture-share">
                <div style={{ transform: `scaleX(${share})` }} />
              </div>
            </>
          ) : (
            <>
              <p className="font-bold underline underline-offset-3">{choose}</p>
              <p className="text-mute max-lg:hidden">or drop it here</p>
            </>
          )}
        </div>
        {!progress && (
          <input
            id={id}
            type="file"
            accept={types.join()}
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
              if (file) {
                void send(file);
              }
            }}
          />
        )}
      </div>
      <Beneath id={`${id}-note`} error={error} hint={hint} />
      {progress ? (
        <TextButton onClick={stop}>
          <Cross />
          Stop
        </TextButton>
      ) : (
        aside
      )}
    </div>
  );
};
