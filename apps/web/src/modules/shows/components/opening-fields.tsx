import { useId } from 'react';
import { MINUTE_MS, ADMISSION_MS } from '@kataar/shared';
import { OptionCards } from '@/common/components/check-chips';
import { Switch } from '@/common/components/switch';
import { plural } from '@/common/helpers/format';
import { DayAndTimeFields } from '@/modules/shows/components/day-and-time-fields';
import { FORM_MOMENT } from '@/modules/shows/constants/form';
import type { OpeningFieldsProps } from '@/modules/shows/types/components';

const OPENING_OPTIONS = [
  { value: false, name: 'As soon as it is on sale' },
  { value: true, name: 'At a set time' },
];

export const OpeningFields = (props: OpeningFieldsProps) => {
  const { form, change } = props;
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="mb-3 text-[1.125rem] font-bold">When do sales open?</legend>
        <OptionCards
          className="sm:grid-cols-2"
          options={OPENING_OPTIONS}
          value={form.opensLater}
          onChange={(opensLater) => change({ opensLater })}
        />
        {form.opensLater && (
          <div className="mt-5">
            <OpeningTime {...props} />
          </div>
        )}
      </fieldset>
      <WaitingRoomSwitch
        on={form.waitingRoom}
        opensLater={form.opensLater}
        onChange={(waitingRoom) => change({ waitingRoom })}
      />
    </>
  );
};

export const OpeningTime = (props: OpeningFieldsProps) => (
  <>
    <DayAndTimeFields
      className="gap-5"
      dayLabel="Opening day"
      timeLabel="Opening time"
      moment={FORM_MOMENT.OPENS}
      {...props}
    />
    <p className="mt-1.5 text-[0.9375rem] text-mute">
      In the venue&apos;s local time. Buyers see a countdown until then.
    </p>
  </>
);

export const WaitingRoomSwitch = ({
  on,
  opensLater,
  onChange,
}: {
  on: boolean;
  opensLater: boolean;
  onChange(on: boolean): void;
}) => {
  const noteId = `${useId()}-note`;
  return (
    <div>
      <Switch on={on} describedBy={noteId} onChange={onChange}>
        Waiting room
      </Switch>
      <p id={noteId} className="mt-1 max-w-xl leading-snug text-mute">
        For a rush. Buyers queue and are let in a few at a time, each with{' '}
        {plural(ADMISSION_MS / MINUTE_MS, 'minute')} to choose. {on && queueOrderText(opensLater)}
      </p>
    </div>
  );
};

const queueOrderText = (opensLater: boolean) =>
  opensLater
    ? 'Everyone who joins before sales open gets a random place, so nobody has to be the fastest.'
    : 'Without a set opening time the queue is in order of arrival. Set a time to give everyone the same chance.';
