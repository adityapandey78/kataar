'use client';
import { useId, useState } from 'react';
import type { HourCycle } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { ConfirmButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { formatDateTime, formatDayTime, plural } from '@/common/helpers/format';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import {
  type OpeningForm,
  OpeningTime,
  RoomSwitch,
} from '@/modules/shows/components/opening-fields';
import { isEmpty, openingErrors, openingOf } from '@/modules/shows/helpers/event-form';
import { roomOffNotice } from '@/modules/shows/helpers/notices';
import { openingChanged, salesOpened } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  opensAt: string;
  startsAt: string;
  timezone: string;
  waitingRoom: boolean;
  /** How many people the waiting room has, or null while that is not known. */
  joined: number | null;
  now: number;
  mayChange: boolean;
  hourCycle: HourCycle;
  /** Without a time: now. */
  onSave(change: { salesOpenAt: string | null; waitingRoom: boolean }): Promise<unknown>;
}

/** When the sales of a published event open by themselves. Everything about it can be changed until they have. */
export const OpeningPanel = ({
  name,
  opensAt,
  startsAt,
  timezone,
  waitingRoom,
  joined,
  now,
  mayChange,
  hourCycle,
  onSave,
}: Props) => {
  const roomOffId = useId();
  // Null while nobody is changing it
  const [form, setForm] = useState<OpeningForm | null>(null);
  const { busy, error, run, clearError } = useAction();
  const changing = form !== null;
  const { form: fields, opener } = useInPlace(changing);

  if (!changing) {
    const start = () => {
      const { date: opensDate, time: opensTime } = wallClock(opensAt, timezone);
      setForm({ opensLater: true, opensDate, opensTime, waitingRoom });
    };
    return (
      <Panel
        title="Opening"
        aside={mayChange && <ChangeButton ref={opener} what="when sales open" onClick={start} />}
      >
        <div className="border-t border-line pt-5">
          <p className="display text-[clamp(2.5rem,11vw,4.5rem)]">
            {formatDateTime(opensAt, timezone)}
          </p>
          <p className="figures mt-3 text-lg font-bold">{untilWords(Date.parse(opensAt) - now)}</p>
          <p className="mt-1 max-w-xl text-mute">
            {waitingRoom
              ? 'The waiting room is on. Everyone who joins before then gets a random place in line.'
              : 'There is no waiting room. Once sales open, everyone chooses at the same time.'}{' '}
            Until then, only the box office can sell.
          </p>
          {mayChange && (
            <div className="mt-3">
              <ConfirmButton
                title="Open sales now?"
                body={`Buyers were told ${formatDayTime(opensAt, timezone)}, and whoever comes then finds sales open already.${waitingRoom ? ' Those in the waiting room get their places at once.' : ''} This cannot be undone.`}
                confirmLabel="Open sales"
                keep="Keep the time"
                onConfirm={() => onSave({ salesOpenAt: null, waitingRoom })}
                says={salesOpened(name)}
              >
                Open sales now
              </ConfirmButton>
            </div>
          )}
        </div>
      </Panel>
    );
  }

  const stop = () => {
    clearError();
    setForm(null);
  };
  const roomOff = waitingRoom && !form.waitingRoom ? roomOffNotice(joined) : null;
  const errors = openingErrors(form, Date.parse(startsAt), timezone, now);
  return (
    <Panel title="Opening">
      <form
        ref={fields}
        className="grid gap-6 border-t border-line pt-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const opening = openingOf(form, timezone);
          if (opening === null || !isEmpty(errors)) {
            return;
          }
          const salesOpenAt = new Date(opening).toISOString();
          if (
            await run(
              () => onSave({ salesOpenAt, waitingRoom: form.waitingRoom }),
              openingChanged(name, formatDayTime(salesOpenAt, timezone)),
            )
          ) {
            stop();
          }
        }}
      >
        <div>
          {/* It starts out right, so whatever is wrong is wrong because of the last change, and is said at once */}
          <OpeningTime
            form={form}
            errors={errors}
            change={(part) => setForm({ ...form, ...part })}
            leaveField={() => {}}
            latest={wallClock(startsAt, timezone).date}
            hourCycle={hourCycle}
          />
        </div>
        <RoomSwitch
          on={form.waitingRoom}
          opensLater
          onChange={(on) => setForm({ ...form, waitingRoom: on })}
        />
        {roomOff && (
          // Read out with the button that does it, and not at once: the number changes every few seconds
          <div id={roomOffId}>
            <Notice {...roomOff} />
          </div>
        )}
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel
          busy={busy}
          disabled={!isEmpty(errors)}
          describedBy={roomOff ? roomOffId : undefined}
          onCancel={stop}
        />
      </form>
    </Panel>
  );
};

const MINUTE_MS = 60_000;

/** To the minute. Nobody in the office needs the seconds. */
const untilWords = (ms: number): string => {
  if (ms <= 0) {
    return 'Opening now';
  }
  if (ms < MINUTE_MS) {
    return 'In less than a minute';
  }
  const minutes = Math.floor(ms / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  if (hours >= 48) {
    return `In ${plural(Math.floor(hours / 24), 'day')}`;
  }
  if (hours === 0) {
    return `In ${plural(minutes, 'minute')}`;
  }
  return `In ${plural(hours, 'hour')}${minutes % 60 > 0 ? ` and ${plural(minutes % 60, 'minute')}` : ''}`;
};
