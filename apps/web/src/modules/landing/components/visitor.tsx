'use client';
import Link from 'next/link';
import { createContext, type ReactNode, use } from 'react';
import { ROUTE } from '@/common/constants/routes';
import { useAnswer } from '@/common/hooks/use-answer';
import { accountQuestion } from '@/common/services/account';
import type { Account } from '@/common/types/services';

const VisitorContext = createContext<Account | null>(null);

/** Who is looking, once known. Asked after the page is up; until then, and when it fails, everyone is a stranger. */
export const useVisitor = () => use(VisitorContext);

export const VisitorProvider = ({ children }: { children: ReactNode }) => {
  const { data } = useAnswer(accountQuestion);
  return <VisitorContext value={data ?? null}>{children}</VisitorContext>;
};

/** The organization someone works for here. */
export const organizationOf = (account: Account | null) =>
  account?.active ?? account?.organizations[0] ?? null;

/** Someone with an account has only the store left to name. */
export const OpenStore = ({ className }: { className?: string }) => {
  return (
    <Link href={useVisitor() ? ROUTE.WELCOME : ROUTE.SIGNUP} className={className}>
      Open your store
    </Link>
  );
};
