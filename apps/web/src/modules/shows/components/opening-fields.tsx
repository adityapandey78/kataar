import { useId } from 'react';
import { ADMISSION_MS, type HourCycle } from '@kataar/shared';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { Switch } from '@/common/components/switch';
import { todayIn } from '@/common/helpers/calendar';
import { plural } from '@/common/helpers/format';
import type { EventForm } from '@/modules/shows/helpers/event-form';
import type { StepProps } from '@/modules/shows/types';

export type OpeningForm = Pick<EventForm, 'opensLater' | 'opensDate' | 'opensTime' | 'waitingRoom'>;

interface Props extends Pick<StepProps, 'errors' | 'change' | 'leaveField'> {
  form: OpeningForm;
  /** The event's own day, the last one possible. */
  latest: string | null;
  hourCycle: HourCycle;
}

const WAYS = [
  { later: false, name: 'As soon as it is on sale' },
  { later: true, name: 'At a set time' },
];

/** When buyers can start to buy, and whether they stand in line for it. */
export const OpeningFields = (props: Props) => {
  const { form, change } = props;
  const id = useId();
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="mb-3 text-[1.125rem] font-bold">When do sales open?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {WAYS.map(({ later, name }) => (
            <label key={name} className="option-card">
              <input
                type="radio"
                name={`${id}-opens`}
                checked={form.opensLater === later}
                onChange={() => change({ opensLater: later })}
              />
              <span className="font-semibold">{name}</span>
            </label>
          ))}
        </div>
        {form.opensLater && (
          <div className="mt-5">
            <OpeningTime {...props} />
          </div>
        )}
      </fieldset>
      <RoomSwitch
        on={form.waitingRoom}
        opensLater={form.opensLater}
        onChange={(waitingRoom) => change({ waitingRoom })}
      />
    </>
  );
};

export const OpeningTime = ({ form, errors, change, leaveField, latest, hourCycle }: Props) => {
  return (
    <>
      <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <DatePicker
          label="Opening day"
          value={form.opensDate}
          min={todayIn()}
          max={latest ?? undefined}
          error={errors.opensDate}
          onChange={(opensDate) => {
            change({ opensDate });
            // Another day can make a time that was chosen before too early or too late
            if (form.opensTime) {
              leaveField('opensTime');
            }
          }}
        />
        <TimePicker
          label="Opening time"
          value={form.opensTime}
          hourCycle={hourCycle}
          error={errors.opensTime}
          onChange={(opensTime) => {
            change({ opensTime });
            leaveField('opensTime');
          }}
        />
      </div>
      <p className="mt-1.5 text-[0.9375rem] text-mute">
        In the venue&apos;s local time. Buyers see a countdown until then.
      </p>
    </>
  );
};

export const RoomSwitch = ({
  on,
  opensLater,
  onChange,
}: {
  on: boolean;
  opensLater: boolean;
  onChange(on: boolean): void;
}) => {
  const id = useId();
  return (
    <div>
      <Switch on={on} describedBy={`${id}-note`} onChange={onChange}>
        Waiting room
      </Switch>
      <p id={`${id}-note`} className="mt-1 max-w-xl leading-snug text-mute">
        For a rush. Buyers stand in line and are let in a few at a time, each with{' '}
        {plural(ADMISSION_MS / 60_000, 'minute')} to choose. {on && lineWords(opensLater)}
      </p>
    </div>
  );
};

const lineWords = (opensLater: boolean) =>
  opensLater
    ? 'Everyone who joins before sales open gets a random place, so nobody has to be the fastest.'
    : 'Without a set opening time the line is in order of arrival. Set a time to give everyone the same chance.';
