'use client';
import { useId, useState } from 'react';
import { MINUTE_MS } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { ConfirmButton } from '@/common/components/text-button';
import { formatDateTime, formatDayTime, plural } from '@/common/helpers/format';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { OpeningTime, WaitingRoomSwitch } from '@/modules/shows/components/opening-fields';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { toIso } from '@/modules/shows/helpers/form-times';
import { waitingRoomOffNotice } from '@/modules/shows/helpers/notices';
import { getOpeningMoment, validateOpening } from '@/modules/shows/helpers/opening-form';
import { openingChanged, salesOpened } from '@/modules/shows/helpers/show-messages';
import type {
  OpeningForm,
  OpeningPanelProps,
  OpenInlineForm,
} from '@/modules/shows/types/components';

export const OpeningPanel = (props: OpeningPanelProps) => {
  const { opensAt, timezone, waitingRoom, now, mayChange } = props;
  return (
    <EditablePanel
      title="Opening"
      what="when sales open"
      mayChange={mayChange}
      renderForm={(inlineForm) => <ChangeOpeningForm {...props} {...inlineForm} />}
    >
      <div className="border-t border-line pt-5">
        <p className="display text-[clamp(2.5rem,11vw,4.5rem)]">
          {formatDateTime(opensAt, timezone)}
        </p>
        <p className="figures mt-3 text-lg font-bold">
          {timeUntilOpening(Date.parse(opensAt) - now)}
        </p>
        <p className="mt-1 max-w-xl text-mute">
          {waitingRoom
            ? 'The waiting room is on. Everyone who joins before then gets a random place in the queue.'
            : 'There is no waiting room. Once sales open, everyone chooses at the same time.'}{' '}
          Until then, only the box office can sell.
        </p>
        {mayChange && <OpenSalesNow {...props} />}
      </div>
    </EditablePanel>
  );
};

const OpenSalesNow = ({ name, opensAt, timezone, waitingRoom, onSave }: OpeningPanelProps) => (
  <div className="mt-3">
    <ConfirmButton
      title="Open sales now?"
      body={`Buyers were told ${formatDayTime(opensAt, timezone)}, and whoever comes then finds sales open already.${waitingRoom ? ' Those in the waiting room get their places at once.' : ''} This cannot be undone.`}
      confirmLabel="Open sales"
      cancelLabel="Keep the time"
      onConfirm={() => onSave({ salesOpenAt: null, waitingRoom })}
      messages={salesOpened(name)}
    >
      Open sales now
    </ConfirmButton>
  </div>
);

const ChangeOpeningForm = ({
  name,
  opensAt,
  startsAt,
  timezone,
  waitingRoom,
  joined,
  now,
  hourCycle,
  onSave,
  formRef,
  closeForm,
}: OpeningPanelProps & OpenInlineForm) => {
  const roomOffId = useId();
  const [form, setForm] = useState<OpeningForm>(() => {
    const { date, time } = wallClock(opensAt, timezone);
    return { opensLater: true, opensDate: date, opensTime: time, waitingRoom };
  });
  const change = (part: Partial<OpeningForm>) => setForm({ ...form, ...part });
  const { busy, error, run } = useAction();
  const errors = validateOpening(form, Date.parse(startsAt), timezone, now);
  const turnsRoomOff = waitingRoom && !form.waitingRoom;

  const save = async () => {
    const opening = getOpeningMoment(form, timezone);
    if (opening === null || !hasNoErrors(errors)) {
      return;
    }
    const salesOpenAt = toIso(opening);
    const isSaved = await run(
      () => onSave({ salesOpenAt, waitingRoom: form.waitingRoom }),
      openingChanged(name, formatDayTime(salesOpenAt, timezone)),
    );
    if (isSaved) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      className="grid gap-6 border-t border-line pt-5"
      busy={busy}
      disabled={!hasNoErrors(errors)}
      describedBy={turnsRoomOff ? roomOffId : undefined}
      error={error}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      <div>
        {/* It starts out right, so whatever is wrong is wrong because of the last change, and is said at once */}
        <OpeningTime
          form={form}
          errors={errors}
          change={change}
          leaveField={() => {}}
          latest={wallClock(startsAt, timezone).date}
          hourCycle={hourCycle}
        />
      </div>
      <WaitingRoomSwitch
        on={form.waitingRoom}
        opensLater
        onChange={(on) => change({ waitingRoom: on })}
      />
      {turnsRoomOff && (
        // Read out with the button that does it, and not at once: the number changes every few seconds
        <div id={roomOffId}>
          <Notice {...waitingRoomOffNotice(joined)} />
        </div>
      )}
    </InlineForm>
  );
};

const timeUntilOpening = (ms: number): string => {
  if (ms <= 0) {
    return 'Opening now';
  }
  if (ms < MINUTE_MS) {
    return 'In less than a minute';
  }
  const minutes = Math.floor(ms / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  const minutesLeft = minutes % 60;
  if (hours >= 48) {
    return `In ${plural(Math.floor(hours / 24), 'day')}`;
  }
  if (hours === 0) {
    return `In ${plural(minutes, 'minute')}`;
  }
  return `In ${plural(hours, 'hour')}${minutesLeft > 0 ? ` and ${plural(minutesLeft, 'minute')}` : ''}`;
};
