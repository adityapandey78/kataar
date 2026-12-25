import { type HourCycle, MAX_EVENT_NAME } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { AboutField } from '@/modules/shows/components/about-field';
import { RulesFields } from '@/modules/shows/components/rules-fields';
import { TypeFields } from '@/modules/shows/components/type-fields';
import { WhenFields } from '@/modules/shows/components/when-fields';
import type { EventForm } from '@/modules/shows/helpers/event-form';
import type { StepProps } from '@/modules/shows/types';

export function DetailsStep({ form, errors, change, leaveField, hourCycle }: StepProps & { form: EventForm; hourCycle: HourCycle }) {
  return (
    <>
      <Field label="Event name" value={form.name} maxLength={MAX_EVENT_NAME} autoComplete="off" error={errors.name} onChange={(event) => change({ name: event.target.value })} onBlur={() => leaveField('name')} />
      <TypeFields form={form} errors={errors} change={change} leaveField={leaveField} />
      <WhenFields form={form} errors={errors} change={change} leaveField={leaveField} hourCycle={hourCycle} />
      <AboutField value={form.about} error={errors.about} onChange={(about) => change({ about })} onBlur={() => leaveField('about')} />
      <RulesFields form={form} errors={errors} change={change} leaveField={leaveField} />
    </>
  );
}
