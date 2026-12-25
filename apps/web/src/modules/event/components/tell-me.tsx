'use client';
import { Button } from '@/common/components/button';
import { Mail } from '@/common/components/icons';
import { WISH_LIST } from '@/common/constants/progress';
import { useWish } from '@/common/hooks/use-wishes';
import { Prompt } from '@/modules/event/components/prompt';

interface Props {
  event: { id: string; name: string };
  storeSlug: string;
  /** Null for whoever is signed out: pressing asks them to sign in first. */
  email: string | null;
  /** While a crowd waits on this page. */
  quiet: boolean;
}

/** Under a sold out event: one press, and we write when places come back. */
export const TellMe = ({ event, storeSlug, email, quiet }: Props) => {
  const { on, busy, check, press } = useWish(WISH_LIST.WAITS, event, { storeSlug, quiet });
  return (
    <Prompt
      text={
        <>
          <strong className="block text-lg font-bold">
            {on ? 'We tell you if tickets come back' : 'Not here all day?'}
          </strong>
          <span className="text-mute">
            {on
              ? `We write${email ? ` to ${email}` : ''} at most once a day, until you stop it or have a ticket.`
              : 'Tickets come back when somebody does not pay or returns theirs. We can write to you then, in the order people asked.'}
          </span>
        </>
      }
    >
      <Button busy={busy} onClick={press} className="max-lg:w-full">
        {!on && <Mail />}
        {on ? 'Stop telling me' : 'Tell me if tickets come back'}
      </Button>
      {check}
    </Prompt>
  );
};
