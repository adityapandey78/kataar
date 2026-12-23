'use client';
import Link from 'next/link';
import { createContext, type ReactNode, use } from 'react';
import { useLoaded } from '@/common/hooks/use-loaded';
import { type Account, fetchAccount } from '@/common/services/account';

const VisitorContext = createContext<Account | null>(null);

/** Who is looking, once known. Asked after the page is up; until then, and when it fails, everyone is a stranger. */
export const useVisitor = () => use(VisitorContext);

export function VisitorProvider({ children }: { children: ReactNode }) {
  const { data } = useLoaded(fetchAccount);
  return <VisitorContext value={data ?? null}>{children}</VisitorContext>;
}

/** The organization someone works for here. */
export const organizationOf = (account: Account | null) => account?.active ?? account?.organizations[0] ?? null;

/** Someone with an account has only the store left to name. */
export function OpenStore({ className }: { className?: string }) {
  return (
    <Link href={useVisitor() ? '/welcome' : '/signup'} className={className}>
      Open your store
    </Link>
  );
}
