'use client';
import { useId, useState } from 'react';
import { FieldHelpText } from '@/common/components/field';
import { Cross } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { UPLOAD_STEP } from '@/common/constants/progress';
import type { FileFieldProps } from '@/common/types/components';
import type { Progress } from '@/common/types/services';

export const FileField = ({
  label,
  chooseLabel,
  types,
  hint,
  upload: { progress, error, send, stop },
  progressText,
  children,
  aside,
}: FileFieldProps) => {
  const id = useId();
  const [isDraggedOver, setIsDraggedOver] = useState(false);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <div
        className={`picture-field ${children ? '' : 'min-h-20 !px-5'}`}
        data-over={isDraggedOver || undefined}
        data-wrong={error ? '' : undefined}
      >
        {children}
        <div className="min-w-0 grow">
          {progress ? (
            <UploadProgress progress={progress} text={progressText[progress.step]} />
          ) : (
            <>
              <p className="font-bold underline underline-offset-3">{chooseLabel}</p>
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
            onDragEnter={() => setIsDraggedOver(true)}
            onDragLeave={() => setIsDraggedOver(false)}
            onDrop={() => setIsDraggedOver(false)}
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
      <FieldHelpText id={`${id}-note`} error={error} hint={hint} />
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

const UploadProgress = ({ progress, text }: { progress: Progress; text: string }) => {
  const isSending = progress.step === UPLOAD_STEP.SENDING;
  const share = isSending ? progress.share : 1;
  return (
    <>
      <p className="figures font-bold">
        <output>{text}</output>
        {isSending && <span aria-hidden>{` ${Math.round(share * 100)}%`}</span>}
      </p>
      <div aria-hidden className="picture-share">
        <div style={{ transform: `scaleX(${share})` }} />
      </div>
    </>
  );
};
