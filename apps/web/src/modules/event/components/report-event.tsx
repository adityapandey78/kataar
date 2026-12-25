'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { MAX_REPORT_DETAILS, REPORT_REASONS, type ReportReason } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Beneath, Field, TextArea } from '@/common/components/field';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { REASONS, whyNotSent } from '@/modules/event/helpers/report';
import type { Report } from '@/modules/event/types/helpers';

const EMPTY = { reason: null as ReportReason | null, details: '', email: '' };

/** For whoever sees that something is wrong with an event. Nobody has to sign in, and what they typed stays until it is sent. */
export const ReportEvent = ({ onSend }: { onSend(report: Report): Promise<unknown> }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [asked, setAsked] = useState(false);
  const [sent, setSent] = useState<{ wantsAnswer: boolean } | null>(null);
  const { busy, error, run } = useAction(whyNotSent);
  const dialog = useRef<HTMLDialogElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
    }
  }, [open]);
  useEffect(() => {
    if (sent) {
      done.current?.focus();
    }
  }, [sent]);

  const change = (part: Partial<typeof EMPTY>) => setForm((current) => ({ ...current, ...part }));
  const close = () => {
    if (busy) {
      return;
    }
    setOpen(false);
    if (sent) {
      setSent(null);
      setForm(EMPTY);
      setAsked(false);
    }
  };
  const missing = asked && form.reason === null ? 'Choose what is wrong.' : null;

  return (
    <>
      <TextButton onClick={() => setOpen(true)}>Report this event</TextButton>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="ask"
        closedby="any"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => open && close()}
      >
        <div className="ask-panel">
          {sent ? (
            <output>
              <strong
                id={`${id}-title`}
                className="display block text-[2.25rem] !leading-none lg:text-[2.75rem]"
              >
                Thank you. A person reads this.
              </strong>
              <span className="mt-4 block text-mute">
                {sent.wantsAnswer
                  ? 'You get an answer within 48 hours.'
                  : 'You left no email, so we cannot write back.'}
              </span>
              <span className="mt-6 block">
                <Button ref={done} onClick={close}>
                  Close
                </Button>
              </span>
            </output>
          ) : (
            <form
              onSubmit={async (submitted) => {
                submitted.preventDefault();
                setAsked(true);
                const { reason, details, email } = form;
                if (reason === null) {
                  return dialog.current
                    ?.querySelector<HTMLInputElement>('input[type="radio"]')
                    ?.focus();
                }
                const report = {
                  reason,
                  ...(details.trim() && { details: details.trim() }),
                  ...(email.trim() && { email: email.trim() }),
                };
                if (await run(() => onSend(report))) {
                  setSent({ wantsAnswer: report.email !== undefined });
                }
              }}
            >
              <h2
                id={`${id}-title`}
                className="display text-[2.25rem] !leading-none lg:text-[2.75rem]"
              >
                What is wrong with it?
              </h2>
              <fieldset
                className="mt-6 grid gap-2"
                aria-describedby={missing ? `${id}-missing` : undefined}
              >
                <legend className="sr-only">What is wrong</legend>
                {REPORT_REASONS.map((reason) => (
                  <label key={reason} className="option-card items-start">
                    <input
                      type="radio"
                      name={`${id}-reason`}
                      checked={form.reason === reason}
                      onChange={() => change({ reason })}
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold">{REASONS[reason].name}</span>
                      {REASONS[reason].help && (
                        <span className="mt-1 block text-[0.9375rem] leading-snug text-mute">
                          {REASONS[reason].help}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
                {missing && <Beneath id={`${id}-missing`} error={missing} />}
              </fieldset>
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
                  You have a ticket and worry about your money? Say so above. We look at those
                  first.
                </p>
              </div>
              {error && (
                <p
                  role="alert"
                  className="mt-4 border-l-4 border-alert py-1 pl-4 font-medium text-alert"
                >
                  {error}
                </p>
              )}
              <div className="ask-answers">
                <Button type="button" tone={BUTTON_TONE.QUIET} disabled={busy} onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" busy={busy}>
                  Send report
                </Button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
};
