'use client';
import { useState } from 'react';
import { TimePicker } from '@/common/components/controls';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatDayTime } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { getEndTime } from '@/modules/shows/helpers/form-times';
import { endTimeError, toEndsAt } from '@/modules/shows/helpers/listing-check';
import { useInlineEdit } from '@/modules/shows/hooks/use-inline-edit';
import type { EndTimeFormProps, EndTimePointProps } from '@/modules/shows/types/components';

export const EndTimePoint = ({
  listing,
  hourCycle,
  messages,
  isFinal,
  onEnd,
  onAnswered,
}: EndTimePointProps) => {
  const isGuessed = listing.endsAt !== null;
  const { isOpen, openForm, closeForm, formRef, openerRef } = useInlineEdit();
  const { busy, error, run, clearError } = useAction();
  /** Null: our guess is right. */
  const saveEnd = async (time: string | null) => {
    if (await run(() => onEnd(time), messages)) {
      onAnswered();
    }
  };
  return (
    <>
      {isOpen ? (
        <EndTimeForm
          formRef={formRef}
          listing={listing}
          hourCycle={hourCycle}
          isFinal={isFinal}
          busy={busy}
          onSave={(time) => void saveEnd(time)}
          onCancel={() => {
            clearError();
            closeForm();
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-7">
          {isGuessed && (
            <TextButton busy={busy} onClick={() => void saveEnd(null)}>
              Yes, that is right
            </TextButton>
          )}
          <TextButton ref={openerRef} disabled={busy} onClick={openForm}>
            {isGuessed ? 'It ends at another time' : 'Say when it ends'}
          </TextButton>
        </div>
      )}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </>
  );
};

const EndTimeForm = ({
  formRef,
  listing: { times, timezone },
  hourCycle,
  isFinal,
  busy,
  onSave,
  onCancel,
}: EndTimeFormProps) => {
  const [time, setTime] = useState(getEndTime(times) ?? '');
  const problem = endTimeError(times, time, timezone);
  const hint = [
    time && !problem && `That is ${formatDayTime(toEndsAt(times, time, timezone), timezone)}.`,
    isFinal && 'You can say it once, because buyers plan their way home by it.',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <InlineForm
      formRef={formRef}
      className="mt-3 grid max-w-56 gap-4"
      busy={busy}
      disabled={!time || problem !== null}
      onSave={() => onSave(time)}
      onCancel={onCancel}
    >
      <TimePicker
        label="Ends at"
        value={time}
        hourCycle={hourCycle}
        hint={hint || undefined}
        error={problem}
        onChange={setTime}
      />
    </InlineForm>
  );
};
