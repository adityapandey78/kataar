import { usePathname } from 'next/navigation';
import { ButtonLink } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { signInPath } from '@/common/helpers/sign-in-path';
import type { Problem } from '@/modules/checkout/types/helpers';

/** Somebody who was signed out meanwhile has a way back in, to this very page. */
export const ProblemNotice = ({
  storeSlug,
  problem: { signIn, ...told },
  action,
}: {
  storeSlug: string;
  problem: Problem;
  action?: React.ReactNode;
}) => {
  const here = usePathname();
  return (
    <Notice
      tone={NOTICE_TONE.FAILED}
      {...told}
      action={signIn ? <ButtonLink href={signInPath(storeSlug, here)}>Sign in</ButtonLink> : action}
    />
  );
};
