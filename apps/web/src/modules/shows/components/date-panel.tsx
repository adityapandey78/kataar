'use client';
import { useState } from 'react';
import type { HourCycle } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatDayTime } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { WhenFields } from '@/modules/shows/components/when-fields';
import { isEmpty } from '@/modules/shows/helpers/event-form';
import {
  timeErrors,
  type TimesForm,
  timesFrom,
  timesToSend,
} from '@/modules/shows/helpers/form-times';
import {
  type Concerned,
  moveWords,
  whyNoMove,
  whyNotMoved,
} from '@/modules/shows/helpers/move-words';
import { dateMoved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';
import type { NewDate, Setup } from '@/modules/shows/services/shows-api';

interface Props {
  name: string;
  times: Pick<Setup, 'startsAt' | 'endsAt' | 'endIsGuess' | 'doorsAt' | 'salesEndAt'>;
  timezone: string;
  now: number;
  hourCycle: HourCycle;
  keepsBatches: boolean;
  /** Whom a new date concerns, right before they are asked. */
  onAsk(): Promise<Concerned>;
  onMove(to: NewDate): Promise<unknown>;
}

/** The date of an event that is on sale. Everybody with a ticket hears of a new one, so it asks first and says how many they are. */
export const DatePanel = ({
  name,
  times,
  timezone,
  now,
  hourCycle,
  keepsBatches,
  onAsk,
  onMove,
}: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<TimesForm | null>(null);
  const [tried, setTried] = useState(false);
  // As it was when they were asked: once it has worked, the page behind it knows the new date already
  const [question, setQuestion] = useState<string | null>(null);
  const asking = useAction();
  const moving = useAction((error) => whyNotMoved(error, timezone));
  const { form: fields, opener } = useInPlace(form !== null);

  if (!form) {
    return (
      <Panel
        title="Date"
        aside={
          <ChangeButton
            ref={opener}
            what={`the date of ${name}`}
            onClick={() => setForm(timesFrom(times, timezone))}
          />
        }
      >
        <div className="border-t border-line pt-5">
          <p className="text-lg font-bold">{formatDayTime(times.startsAt, timezone)}</p>
          <p className="mt-1 max-w-xl text-mute">
            Does it have to be on another day? Move it here. Tickets stay good, and everybody who
            has one is told by email.
          </p>
        </div>
      </Panel>
    );
  }

  const stop = () => {
    asking.clearError();
    setTried(false);
    setForm(null);
  };
  const errors = timeErrors(form, timezone, now);
  const to = isEmpty(errors) ? newDateOf(form, timezone) : null;
  const why = to && question === null && whyNoMove(times.startsAt, to.startsAt, now);
  if (why) {
    errors.time = why;
  }
  return (
    <Panel title="Date">
      <form
        ref={fields}
        className="grid gap-6 border-t border-line pt-5"
        onSubmit={async (event) => {
          event.preventDefault();
          setTried(true);
          if (!to || !isEmpty(errors)) {
            return;
          }
          moving.clearError();
          await asking.run(async () =>
            setQuestion(
              moveWords(
                await onAsk(),
                formatDayTime(times.startsAt, timezone),
                formatDayTime(to.startsAt, timezone),
                keepsBatches,
              ),
            ),
          );
        }}
      >
        <WhenFields
          inSeries
          form={form}
          errors={tried ? errors : {}}
          change={(part) => setForm({ ...form, ...part })}
          leaveField={() => {}}
          hourCycle={hourCycle}
        />
        {asking.error && <Notice tone={NOTICE_TONE.FAILED}>{asking.error}</Notice>}
        <SaveOrCancel busy={asking.busy} disabled={tried && !isEmpty(errors)} onCancel={stop} />
      </form>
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
        onConfirm={async () => {
          if (
            !to ||
            !(await moving.run(
              () => onMove(to),
              dateMoved(name, formatDayTime(to.startsAt, timezone)),
            ))
          ) {
            return;
          }
          setQuestion(null);
          stop();
        }}
      />
    </Panel>
  );
};

/** An end that only we have guessed moves along, and stays a guess. Doors that were cleared are no longer said. */
const newDateOf = (form: TimesForm, timezone: string): NewDate => {
  const { startsAt, endsAt, endIsGuess, doorsAt = null } = timesToSend(form, timezone);
  return { startsAt, doorsAt, ...(!endIsGuess && { endsAt }) };
};
