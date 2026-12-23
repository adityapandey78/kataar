'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { signInPath } from '@/common/helpers/sign-in-path';
import { useViewer } from '@/common/services/auth-client';
import type { Viewer } from '@/common/types/viewer';

/** The signed-in person, or null while finding out or on the way to the sign-in page: the store's, or our own for null. */
export function useSignedIn(storeSlug: string | null): Viewer {
  const router = useRouter();
  const pathname = usePathname();
  const { viewer, loading } = useViewer();
  const signedOut = !loading && viewer === null;
  useEffect(() => {
    if (signedOut) router.replace(signInPath(storeSlug, pathname));
  }, [signedOut, router, storeSlug, pathname]);
  return viewer;
}
