'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signInPath } from '@/common/helpers/sign-in-path';
import { UNREACHABLE } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import type { SignedIn } from '@/common/types/hooks';

/** Null: our own sign-in page, else the store's. */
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
  const [hasFailed, setHasFailed] = useState(failed);
  if (!loading && hasFailed !== failed) {
    setHasFailed(failed);
  }
  return { viewer, error: hasFailed && !viewer ? UNREACHABLE : null, refresh };
};
