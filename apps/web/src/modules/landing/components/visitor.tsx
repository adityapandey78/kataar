'use client';
import Link from 'next/link';
import { ROUTE } from '@/common/constants/routes';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery } from '@/common/services/account';

/** Who is looking, once known. Asked after the page is up; until then, and when it fails, everyone is a stranger. */
export const useVisitor = () => useApiQuery(accountQuery).data ?? null;

export const OpenStoreLink = ({ className }: { className?: string }) => {
  const visitor = useVisitor();
  return (
    <Link href={visitor ? ROUTE.WELCOME : ROUTE.SIGNUP} className={className}>
      Open your store
    </Link>
  );
};
