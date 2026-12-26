import { type FormEvent, useRef, useState } from 'react';
import { MAX_REPORT_DETAILS, REPORT_REASONS, type ReportReason } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field, FieldHelpText, TextArea } from '@/common/components/field';
import { BUTTON_TONE } from '@/common/constants/looks';
import { REPORT_REASON_TEXTS, toReport } from '@/modules/event/helpers/report';
import type {
  ReportForm as ReportFormValues,
  ReportFormProps,
} from '@/modules/event/types/components';

export const ReportForm = ({ titleId, busy, error, onSubmit, onCancel }: ReportFormProps) => {
  const [form, setForm] = useState<ReportFormValues>({ reason: null, details: '', email: '' });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const formElement = useRef<HTMLFormElement>(null);
  const change = (part: Partial<ReportFormValues>) =>
    setForm((current) => ({ ...current, ...part }));

  const handleSubmit = (submitted: FormEvent) => {
    submitted.preventDefault();
    setHasSubmitted(true);
    const report = toReport(form);
    if (report === null) {
      return formElement.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
    }
    onSubmit(report);
  };

  return (
    <form ref={formElement} onSubmit={handleSubmit}>
      <h2 id={titleId} className="display text-[2.25rem] !leading-none lg:text-[2.75rem]">
        What is wrong with it?
      </h2>
      <ReasonFields
        id={titleId}
        chosen={form.reason}
        isMissing={hasSubmitted && form.reason === null}
        onChoose={(reason) => change({ reason })}
      />
      <div className="mt-6 grid gap-5">
        <TextArea
          label="What did you see?"
          rows={4}
          maxLength={MAX_REPORT_DETAILS}
          value={form.details}
          hint="The more exactly, the faster we find it. A link helps."
          onChange={(event) => change({ details: event.target.value })}
        />
        <Field
          label="Your email, if you want an answer"
          type="email"
          autoComplete="email"
          value={form.email}
          hint="The organizer never sees it."
          onChange={(event) => change({ email: event.target.value })}
        />
        <p className="text-[0.9375rem] leading-snug text-mute">
          You have a ticket and worry about your money? Say so above. We look at those first.
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-4 border-l-4 border-alert py-1 pl-4 font-medium text-alert">
          {error}
        </p>
      )}
      <div className="ask-answers">
        <Button type="button" tone={BUTTON_TONE.QUIET} disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          Send report
        </Button>
      </div>
    </form>
  );
};

const ReasonFields = ({
  id,
  chosen,
  isMissing,
  onChoose,
}: {
  id: string;
  chosen: ReportReason | null;
  isMissing: boolean;
  onChoose(reason: ReportReason): void;
}) => (
  <fieldset className="mt-6 grid gap-2" aria-describedby={isMissing ? `${id}-missing` : undefined}>
    <legend className="sr-only">What is wrong</legend>
    {REPORT_REASONS.map((reason) => {
      const { name, help } = REPORT_REASON_TEXTS[reason];
      return (
        <label key={reason} className="option-card items-start">
          <input
            type="radio"
            name={`${id}-reason`}
            checked={chosen === reason}
            onChange={() => onChoose(reason)}
          />
          <span className="min-w-0">
            <span className="block font-semibold">{name}</span>
            {help && (
              <span className="mt-1 block text-[0.9375rem] leading-snug text-mute">{help}</span>
            )}
          </span>
        </label>
      );
    })}
    {isMissing && <FieldHelpText id={`${id}-missing`} error="Choose what is wrong." />}
  </fieldset>
);
