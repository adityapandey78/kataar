'use client';
import Link from 'next/link';
import { OPEN_STORE_LABEL } from '@/common/constants/demo';
import { openStorePath } from '@/common/helpers/sign-in-path';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { accountQuery } from '@/common/services/account';

/** Who is looking, once known. Asked after the page is up; until then, and when it fails, everyone is a stranger. */
export const useVisitor = () => useApiQuery(accountQuery).data ?? null;

export const OpenStoreLink = ({ className }: { className?: string }) => {
  const visitor = useVisitor();
  return (
    <Link href={openStorePath(visitor !== null)} className={className}>
      {OPEN_STORE_LABEL}
    </Link>
  );
};
