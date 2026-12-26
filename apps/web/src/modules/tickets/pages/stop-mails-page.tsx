'use client';
import { useState } from 'react';
import { Button, ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Notice } from '@/common/components/notice';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { useAction } from '@/common/hooks/use-action';
import { explainNotStopped, STOP_MAILS_MESSAGES } from '@/modules/tickets/helpers/ticket-messages';
import { stopEventMails } from '@/modules/tickets/services/tickets-api';

/** Where the link in "Tickets are back" leads. It takes a press, because mail programs open links by themselves to look at them. */
export const StopMailsPage = () => {
  const { busy, error, run } = useAction(explainNotStopped);
  const [isStopped, setIsStopped] = useState(false);
  const stopMails = async () => {
    // After the #, so that it never reached a server's log
    const code = window.location.hash.slice(1);
    setIsStopped(await run(() => stopEventMails(code), STOP_MAILS_MESSAGES));
  };
  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-26 lg:px-10 lg:pt-32">
      {isStopped ? (
        <Empty
          as="h1"
          title="No more of these"
          action={<ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>}
        >
          We do not write to you about this event any more. If you change your mind, ask again on
          its page.
        </Empty>
      ) : (
        <Empty
          as="h1"
          title="Stop these mails?"
          action={
            <Button tone={BUTTON_TONE.PRIMARY} busy={busy} onClick={() => void stopMails()}>
              Stop them
            </Button>
          }
        >
          You asked us to tell you when tickets for an event come back. Press the button, and we do
          not write to you about it any more.
        </Empty>
      )}
      {error && (
        <div className="mt-8 max-w-xl">
          <Notice tone={NOTICE_TONE.FAILED} text={error} />
        </div>
      )}
    </div>
  );
};
