'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signInPath } from '@/common/helpers/sign-in-path';
import { UNREACHABLE } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import type { Viewer } from '@/common/types/viewer';

interface SignedIn {
  /** Null while finding out, when that failed, and on the way to the sign-in page. */
  viewer: Viewer;
  error: string | null;
  /** Asks again who it is. */
  refresh(): Promise<void>;
}

/** The signed-in person. Somebody who is signed out goes to the sign-in page: the store's, or our own for null. */
export const useSignedIn = (storeSlug: string | null): SignedIn => {
  const router = useRouter();
  const pathname = usePathname();
  const { viewer, loading, signedOut, failed, refresh } = useViewer();
  useEffect(() => {
    if (signedOut) {
      router.replace(signInPath(storeSlug, pathname));
    }
  }, [signedOut, router, storeSlug, pathname]);
  // Asking again clears the error for a moment, and what says so should not blink
  const [lost, setLost] = useState(failed);
  if (!loading && lost !== failed) {
    setLost(failed);
  }
  return { viewer, error: lost && !viewer ? UNREACHABLE : null, refresh };
};
