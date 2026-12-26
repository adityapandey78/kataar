'use client';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { useViewer } from '@/common/services/auth-client';
import { myTicketsQuery } from '@/common/services/my-tickets';

/** Null while nobody is signed in, and while it is not `isEnabled`. */
export const useMyTickets = (isEnabled: boolean) => {
  const { viewer } = useViewer();
  return useApiQuery(viewer && isEnabled ? myTicketsQuery(viewer.email) : null);
};
