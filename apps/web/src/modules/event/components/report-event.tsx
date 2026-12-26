'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { ReportForm } from '@/modules/event/components/report-form';
import { explainReportFailure } from '@/modules/event/helpers/report';
import type { Report } from '@/modules/event/types/helpers';

export const ReportEvent = ({ onSend }: { onSend(report: Report): Promise<unknown> }) => {
  const titleId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [sent, setSent] = useState<{ wantsAnswer: boolean } | null>(null);
  const { busy, error, run } = useAction(explainReportFailure);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isOpen) {
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
    }
  }, [isOpen]);

  const close = () => {
    if (busy) {
      return;
    }
    setIsOpen(false);
    setSent(null);
  };
  const send = async (report: Report) => {
    if (await run(() => onSend(report))) {
      setSent({ wantsAnswer: report.email !== undefined });
    }
  };

  return (
    <>
      <TextButton onClick={() => setIsOpen(true)}>Report this event</TextButton>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="ask"
        closedby="any"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => isOpen && close()}
      >
        <div className="ask-panel">
          {sent ? (
            <ThankYou titleId={titleId} wantsAnswer={sent.wantsAnswer} onClose={close} />
          ) : (
            // Not there while it says thank you, so that the next report starts empty
            <ReportForm
              titleId={titleId}
              busy={busy}
              error={error}
              onSubmit={(report) => void send(report)}
              onCancel={close}
            />
          )}
        </div>
      </dialog>
    </>
  );
};

const ThankYou = ({
  titleId,
  wantsAnswer,
  onClose,
}: {
  titleId: string;
  wantsAnswer: boolean;
  onClose(): void;
}) => {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => closeButton.current?.focus(), []);
  return (
    <output>
      <strong id={titleId} className="display block text-[2.25rem] !leading-none lg:text-[2.75rem]">
        Thank you. A person reads this.
      </strong>
      <span className="mt-4 block text-mute">
        {wantsAnswer
          ? 'You get an answer within 48 hours.'
          : 'You left no email, so we cannot write back.'}
      </span>
      <span className="mt-6 block">
        <Button ref={closeButton} onClick={onClose}>
          Close
        </Button>
      </span>
    </output>
  );
};
