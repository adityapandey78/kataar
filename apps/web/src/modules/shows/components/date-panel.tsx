'use client';
import { useState } from 'react';
import { ConfirmDialog } from '@/common/components/dialog';
import { formatDayTime } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { WhenFields } from '@/modules/shows/components/when-fields';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { toTimesBody, toTimesForm } from '@/modules/shows/helpers/form-times';
import { moveErrorText, moveProblem, moveQuestionText } from '@/modules/shows/helpers/move-text';
import { dateMoved } from '@/modules/shows/helpers/show-messages';
import { validateTimes } from '@/modules/shows/helpers/time-errors';
import type { DatePanelProps, OpenInlineForm } from '@/modules/shows/types/components';
import type { TimesForm } from '@/modules/shows/types/helpers';
import type { NewDate } from '@/modules/shows/types/services';

/** Everybody with a ticket hears of a new date, so it asks first and says how many they are. */
export const DatePanel = (props: DatePanelProps) => {
  const { name, times, timezone } = props;
  return (
    <EditablePanel
      title="Date"
      what={`the date of ${name}`}
      mayChange
      renderForm={(inlineForm) => <MoveDateForm {...props} {...inlineForm} />}
    >
      <div className="border-t border-line pt-5">
        <p className="text-lg font-bold">{formatDayTime(times.startsAt, timezone)}</p>
        <p className="mt-1 max-w-xl text-mute">
          Does it have to be on another day? Move it here. Tickets stay good, and everybody who has
          one is told by email.
        </p>
      </div>
    </EditablePanel>
  );
};

const MoveDateForm = ({
  name,
  times,
  timezone,
  now,
  hourCycle,
  keepsBatches,
  onAsk,
  onMove,
  formRef,
  closeForm,
}: DatePanelProps & OpenInlineForm) => {
  const [form, setForm] = useState(() => toTimesForm(times, timezone));
  const [hasTriedToSave, setHasTriedToSave] = useState(false);
  // As it was when they were asked: once it has worked, the page behind it knows the new date already
  const [question, setQuestion] = useState<string | null>(null);
  const asking = useAction();
  const moving = useAction((error) => moveErrorText(error, timezone));

  const errors = validateTimes(form, timezone, now);
  const newDate = hasNoErrors(errors) ? newDateOf(form, timezone) : null;
  const refusal =
    newDate && question === null && moveProblem(times.startsAt, newDate.startsAt, now);
  if (refusal) {
    errors.time = refusal;
  }

  const askToMove = async () => {
    setHasTriedToSave(true);
    if (!newDate || !hasNoErrors(errors)) {
      return;
    }
    moving.clearError();
    await asking.run(async () => {
      const concerned = await onAsk();
      setQuestion(
        moveQuestionText(
          concerned,
          formatDayTime(times.startsAt, timezone),
          formatDayTime(newDate.startsAt, timezone),
          keepsBatches,
        ),
      );
    });
  };
  const move = async () => {
    if (!newDate) {
      return;
    }
    const messages = dateMoved(name, formatDayTime(newDate.startsAt, timezone));
    if (await moving.run(() => onMove(newDate), messages)) {
      closeForm();
    }
  };
  return (
    <>
      <InlineForm
        formRef={formRef}
        className="grid gap-6 border-t border-line pt-5"
        busy={asking.busy}
        disabled={hasTriedToSave && !hasNoErrors(errors)}
        error={asking.error}
        onSave={() => void askToMove()}
        onCancel={closeForm}
      >
        <WhenFields
          inSeries
          form={form}
          errors={hasTriedToSave ? errors : {}}
          change={(part) => setForm({ ...form, ...part })}
          leaveField={() => {}}
          hourCycle={hourCycle}
        />
      </InlineForm>
      <ConfirmDialog
        open={question !== null}
        title={`Move ${name}?`}
        body={question}
        confirmLabel="Move it"
        cancelLabel="Keep the date"
        danger
        busy={moving.busy}
        error={moving.error}
        onCancel={() => setQuestion(null)}
        onConfirm={move}
      />
    </>
  );
};

/** An end that only we have guessed moves along, and stays a guess. Doors that were cleared are no longer said. */
const newDateOf = (form: TimesForm, timezone: string): NewDate => {
  const { startsAt, endsAt, endIsGuess, doorsAt = null } = toTimesBody(form, timezone);
  return { startsAt, doorsAt, ...(!endIsGuess && { endsAt }) };
};
