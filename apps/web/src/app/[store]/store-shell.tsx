'use client';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Shell } from '@/components/screens/shell';
import { authClient, useViewer } from '@/lib/auth-client';
import { signInPath } from '@/lib/sign-in-path';

export function StoreShell({ storeName, storeSlug, children }: { storeName: string; storeSlug: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { viewer } = useViewer();
  const signInHref = pathname.endsWith('/sign-in') ? null : signInPath(storeSlug, pathname);
  const signOut = async () => {
    await authClient.signOut();
    router.push(`/${storeSlug}`);
  };
  return (
    <Shell storeName={storeName} storeSlug={storeSlug} viewer={viewer} signInHref={signInHref} onSignOut={() => void signOut()}>
      {children}
    </Shell>
  );
}
