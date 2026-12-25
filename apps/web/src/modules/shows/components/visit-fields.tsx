import { type ReactNode, useId } from 'react';
import {
  type EventKind,
  isForChildren,
  isOuting,
  MAX_OPENING_HOURS,
  SETTINGS,
  settingOf,
  WEATHER_PLANS,
} from '@kataar/shared';
import { RadioChips } from '@/common/components/check-chips';
import { Beneath, Field, TextArea } from '@/common/components/field';
import { LEVEL_WORDS, SETTING_NAMES, WEATHER_WORDS } from '@/common/constants/visit';
import { YES_NO } from '@/modules/shows/constants/form';
import type { Errors } from '@/modules/shows/helpers/event-form';
import {
  questionsFor,
  THINGS,
  venueWords,
  type VisitForm,
} from '@/modules/shows/helpers/visit-form';

interface Props {
  /** What the event is, because each type has questions of its own. */
  event: EventKind;
  form: VisitForm;
  errors: Errors;
  change(part: Partial<VisitForm>): void;
  leaveField?(field: string): void;
}

const THING_WORDS: Readonly<Record<(typeof THINGS)[number], { label: string; hint: string }>> = {
  included: { label: 'What is included?', hint: 'Separate with commas: bus, breakfast, guide.' },
  notIncluded: {
    label: 'What is not included?',
    hint: 'Separate with commas: lunch, entry to the fort.',
  },
  bring: {
    label: 'What should people bring?',
    hint: 'Separate with commas: water, shoes with grip, ID card. It stands on their tickets too.',
  },
};

/** What somebody has to know who takes part or drops in. For everything else only where it is held, and whether it is for children. */
export const VisitFields = ({ event, form, errors, change, leaveField }: Props) => {
  const asked = questionsFor(event);
  return (
    <>
      {asked.levels.length > 0 && (
        <OptionCards
          legend={isOuting(event) ? 'How hard is it?' : 'Who is it for?'}
          hint={
            isOuting(event)
              ? 'In doubt, choose the harder one. Nobody should find out halfway up that it is too much.'
              : undefined
          }
          options={asked.levels}
          value={form.level}
          words={LEVEL_WORDS}
          onChange={(level) => change({ level })}
        />
      )}
      {asked.things &&
        THINGS.map((field) => (
          <TextArea
            key={field}
            rows={2}
            {...THING_WORDS[field]}
            value={form[field]}
            error={errors[field]}
            onChange={(typed) => change({ [field]: typed.target.value })}
            onBlur={() => leaveField?.(field)}
          />
        ))}
      {asked.weather && (
        <OptionCards
          legend="What if the weather is bad?"
          hint="People ask this first. Answer it once here."
          options={WEATHER_PLANS}
          value={form.weather}
          words={WEATHER_WORDS}
          onChange={(weather) => change({ weather })}
        />
      )}
      {asked.openingHours && (
        <Field
          label="Opening hours"
          autoComplete="off"
          maxLength={MAX_OPENING_HOURS}
          value={form.openingHours}
          hint="For example: Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays."
          error={errors.openingHours}
          onChange={(typed) => change({ openingHours: typed.target.value })}
          onBlur={() => leaveField?.('openingHours')}
        />
      )}
      <div>
        <RadioChips
          legend="Indoors, outdoors or both?"
          value={settingOf({ ...event, setting: form.setting })}
          options={SETTINGS}
          name={(setting) => SETTING_NAMES[setting]}
          onChange={(setting) => change({ setting })}
        />
        <RadioChips
          legend="Is it for children?"
          hint="Made for them, not only allowed."
          value={
            isForChildren({ ...event, forChildren: form.forChildren }) ? YES_NO.YES : YES_NO.NO
          }
          options={[YES_NO.YES, YES_NO.NO]}
          name={(answer) => (answer === YES_NO.YES ? 'Yes' : 'No')}
          onChange={(answer) => change({ forChildren: answer === YES_NO.YES })}
        />
      </div>
    </>
  );
};

export const VenueHint = ({ event }: { event: EventKind }) => {
  const { hint } = venueWords(event);
  return hint && <p className="-mt-3 text-lg text-mute">{hint}</p>;
};

interface OptionProps<Value extends string> {
  legend: string;
  hint?: ReactNode;
  options: readonly Value[];
  /** Null: none yet. */
  value: Value | null;
  words: Readonly<Record<Value, { name: string; means: string }>>;
  onChange(value: Value): void;
}

/** One of a few, each with the sentence that buyers will read. */
const OptionCards = <Value extends string>({
  legend,
  hint,
  options,
  value,
  words,
  onChange,
}: OptionProps<Value>) => {
  const id = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label key={option} htmlFor={`${id}-${option}`} className="option-card">
            <input
              id={`${id}-${option}`}
              type="radio"
              name={id}
              aria-labelledby={`${id}-${option}-name`}
              aria-describedby={`${id}-${option}-means`}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            <span className="min-w-0">
              <strong id={`${id}-${option}-name`} className="block">
                {words[option].name}
              </strong>
              <span
                id={`${id}-${option}-means`}
                className="block text-[0.9375rem] leading-snug text-mute"
              >
                {words[option].means}
              </span>
            </span>
          </label>
        ))}
      </div>
      {hint && <Beneath id={`${id}-hint`} hint={hint} />}
    </fieldset>
  );
};
