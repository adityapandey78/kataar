'use client';
import { type SubmitEvent, useState } from 'react';
import { MAX_WEBHOOK_URL, WEBHOOK_EVENT, WEBHOOK_EVENTS, type WebhookEvent } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { getHost, readWebhookForm } from '@/modules/settings/helpers/webhook-text';
import type { WebhookFormProps } from '@/modules/settings/types/components';
import type { WebhookErrors } from '@/modules/settings/types/helpers';

const EVENT_CHOICES: Readonly<Record<WebhookEvent, string>> = {
  [WEBHOOK_EVENT.BOOKING_CONFIRMED]: 'A booking is confirmed',
  [WEBHOOK_EVENT.BOOKING_CANCELLED]: 'A booking is cancelled',
};

export const WebhookForm = ({
  buttonLabel,
  getMessages,
  initialValues,
  urlHint,
  takesFocus = false,
  onSave,
  children,
}: WebhookFormProps) => {
  const { busy, error, run } = useAction();
  const [errors, setErrors] = useState<WebhookErrors>({});
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { values, errors: newErrors } = readWebhookForm(new FormData(event.currentTarget));
    setErrors(newErrors);
    if (Object.keys(newErrors).length === 0) {
      void run(() => onSave(values), getMessages(getHost(values.url)));
    }
  };
  return (
    <form noValidate onSubmit={submit} className="mb-6 grid max-w-md gap-5">
      <Field
        ref={(field) => {
          if (takesFocus) {
            field?.focus();
          }
        }}
        label="Address"
        hint={urlHint}
        name="url"
        type="url"
        inputMode="url"
        placeholder="https://"
        autoComplete="off"
        maxLength={MAX_WEBHOOK_URL}
        defaultValue={initialValues.url}
        error={errors.url}
      />
      <EventChoices chosen={initialValues.events} error={errors.events} />
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      <div className="flex items-center gap-6">
        <Button type="submit" size={BUTTON_SIZE.SMALL} busy={busy}>
          {buttonLabel}
        </Button>
        {children}
      </div>
    </form>
  );
};

const EventChoices = ({ chosen, error }: { chosen: WebhookEvent[]; error?: string }) => (
  <fieldset aria-describedby={error ? 'events-error' : undefined}>
    <legend className="mb-1 font-semibold">Tell it about</legend>
    {WEBHOOK_EVENTS.map((event) => (
      <label key={event} className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="events"
          value={event}
          defaultChecked={chosen.includes(event)}
          className="size-5 accent-ink"
        />
        {EVENT_CHOICES[event]}
      </label>
    ))}
    {error && (
      <p id="events-error" role="alert" className="font-medium text-alert">
        {error}
      </p>
    )}
  </fieldset>
);
