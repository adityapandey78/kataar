import { SIGNED_IN } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { signInWithPassword } from '@/common/services/account';
import type { Account } from '@/common/types/services';
import type { VisitorSide } from '@/modules/landing/constants/sale';
import type { DemoPeople } from '@/modules/landing/types/landing';
import type { ContinueLink, DemoEntry } from '@/modules/landing/types/pages';

export const useDemoEntry = (demo: DemoPeople | null, account: Account | null) => {
  const entering = useAction(explainAuth);

  const enter = (email: string, password: string, href: string) =>
    entering.run(() => signInWithPassword(email, password).then(() => email), SIGNED_IN, {
      buttonName: email,
      // Afresh, so nothing on the next page remembers being someone else
      navigate: () => window.location.assign(href),
    });

  return (
    side: VisitorSide,
    { href, label, note }: ContinueLink & { note: string },
  ): DemoEntry | null => {
    if (!demo) {
      return null;
    }
    const email = demo[side];
    const isPressed = entering.pressed === email;
    return {
      href,
      label,
      note,
      isMe: account?.user.email === email,
      isBusy: entering.busy && isPressed,
      isDisabled: entering.busy,
      error: isPressed ? entering.error : null,
      onEnter: () => void enter(email, demo.password, href),
    };
  };
};
