'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { Viewer } from '@/components/screens/props';
import { useViewer } from './auth-client';
import { signInPath } from './sign-in-path';

/** The signed-in person, or null while finding out or on the way to the sign-in page. */
export function useSignedIn(storeSlug: string): Viewer {
  const router = useRouter();
  const pathname = usePathname();
  const { viewer, loading } = useViewer();
  const signedOut = !loading && viewer === null;
  useEffect(() => {
    if (signedOut) router.replace(signInPath(storeSlug, pathname));
  }, [signedOut, router, storeSlug, pathname]);
  return viewer;
}
