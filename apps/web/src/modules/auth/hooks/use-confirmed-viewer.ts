'use client';
import { useEffect, useState } from 'react';
import { useViewer } from '@/common/services/auth-client';

/**
 * The signed-in person, asked for once more if this tab believes that there is one. They may be here because the API said that their
 * session has ended, and the page would send them back at once.
 */
export const useConfirmedViewer = () => {
  const { viewer, refresh } = useViewer();
  const [isConfirmed, setIsConfirmed] = useState(viewer === null);
  useEffect(() => {
    if (!isConfirmed) {
      void refresh().finally(() => setIsConfirmed(true));
    }
  }, [isConfirmed, refresh]);
  return { viewer, isSignedIn: viewer !== null && isConfirmed, refresh };
};
