'use client';
import { useAnswer } from '@/common/hooks/use-answer';
import { useViewer } from '@/common/services/auth-client';
import { myTicketsQuestion } from '@/common/services/my-tickets';

/** Everything the signed-in person has bought or is buying; null while nobody is, and while it is not `wanted`. */
export const useMyTickets = (wanted: boolean) => {
  const { viewer } = useViewer();
  return useAnswer(viewer && wanted ? myTicketsQuestion(viewer.email) : null);
};
