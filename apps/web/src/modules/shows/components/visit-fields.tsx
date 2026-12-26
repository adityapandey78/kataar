import { useId } from 'react';
import {
  type EventKind,
  isForChildren,
  isOuting,
  MAX_OPENING_HOURS,
  SETTINGS,
  settingOf,
  WEATHER_PLANS,
} from '@kataar/shared';
import { OptionCards, RadioChips } from '@/common/components/check-chips';
import { FieldHelpText, Field, TextArea } from '@/common/components/field';
import { LEVEL_WORDS, SETTING_NAMES, WEATHER_WORDS } from '@/common/constants/visit';
import { YES_NO } from '@/modules/shows/constants/form';
import {
  getVenueTexts,
  getVisitQuestions,
  VISIT_LIST_FIELDS,
} from '@/modules/shows/helpers/visit-form';
import type { OptionQuestionProps, VisitFieldsProps } from '@/modules/shows/types/components';

const LIST_TEXTS: Readonly<
  Record<(typeof VISIT_LIST_FIELDS)[number], { label: string; hint: string }>
> = {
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

export const VisitFields = ({ event, form, errors, change, leaveField }: VisitFieldsProps) => {
  const questions = getVisitQuestions(event);
  const isActivity = isOuting(event);
  return (
    <>
      {questions.levels.length > 0 && (
        <OptionQuestion
          legend={isActivity ? 'How hard is it?' : 'Who is it for?'}
          hint={
            isActivity
              ? 'In doubt, choose the harder one. Nobody should find out halfway up that it is too much.'
              : undefined
          }
          options={questions.levels}
          value={form.level}
          texts={LEVEL_WORDS}
          onChange={(level) => change({ level })}
        />
      )}
      {questions.things &&
        VISIT_LIST_FIELDS.map((field) => (
          <TextArea
            key={field}
            rows={2}
            {...LIST_TEXTS[field]}
            value={form[field]}
            error={errors[field]}
            onChange={(typed) => change({ [field]: typed.target.value })}
            onBlur={() => leaveField?.(field)}
          />
        ))}
      {questions.weather && (
        <OptionQuestion
          legend="What if the weather is bad?"
          hint="People ask this first. Answer it once here."
          options={WEATHER_PLANS}
          value={form.weather}
          texts={WEATHER_WORDS}
          onChange={(weather) => change({ weather })}
        />
      )}
      {questions.openingHours && (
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
  const { hint } = getVenueTexts(event);
  return hint && <p className="-mt-3 text-lg text-mute">{hint}</p>;
};

const OptionQuestion = <Value extends string>({
  legend,
  hint,
  options,
  value,
  texts,
  onChange,
}: OptionQuestionProps<Value>) => {
  const hintId = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? hintId : undefined}>
      <legend className="mb-2.5 font-semibold">{legend}</legend>
      <OptionCards
        options={options.map((option) => ({ value: option, ...texts[option] }))}
        value={value}
        onChange={onChange}
      />
      {hint && <FieldHelpText id={hintId} hint={hint} />}
    </fieldset>
  );
};
