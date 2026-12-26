'use client';
import { Button } from '@/common/components/button';
import { Mail } from '@/common/components/icons';
import { WISH_LIST } from '@/common/constants/progress';
import { useWish } from '@/common/hooks/use-wishes';
import { Prompt } from '@/modules/event/components/prompt';
import type { NotifyWhenAvailableProps } from '@/modules/event/types/components';

export const NotifyWhenAvailable = ({
  event,
  storeSlug,
  email,
  isQuiet,
}: NotifyWhenAvailableProps) => {
  const { isOn, busy, check, toggle } = useWish(WISH_LIST.WAITS, event, {
    storeSlug,
    isQuiet,
  });
  return (
    <Prompt
      text={
        <>
          <strong className="block text-lg font-bold">
            {isOn ? 'We tell you if tickets come back' : 'Not here all day?'}
          </strong>
          <span className="text-mute">
            {isOn
              ? `We write${email ? ` to ${email}` : ''} at most once a day, until you stop it or have a ticket.`
              : 'Tickets come back when somebody does not pay or returns theirs. We can write to you then, in the order people asked.'}
          </span>
        </>
      }
    >
      <Button busy={busy} onClick={toggle} className="max-lg:w-full">
        {!isOn && <Mail />}
        {isOn ? 'Stop telling me' : 'Tell me if tickets come back'}
      </Button>
      {check}
    </Prompt>
  );
};
