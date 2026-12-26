import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { NOTICE_TONE } from '@/common/constants/looks';
import { signInPath } from '@/common/helpers/sign-in-path';
import type { Problem } from '@/modules/checkout/types/helpers';

export const ProblemNotice = ({
  storeSlug,
  problem: { needsSignIn, ...content },
  action,
}: {
  storeSlug: string;
  problem: Problem;
  action?: ReactNode;
}) => {
  const pathname = usePathname();
  const signInLink = <ButtonLink href={signInPath(storeSlug, pathname)}>Sign in</ButtonLink>;
  return (
    <Notice tone={NOTICE_TONE.FAILED} {...content} action={needsSignIn ? signInLink : action} />
  );
};
