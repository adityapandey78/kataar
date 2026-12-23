'use client';
import { useCallback } from 'react';
import { useLoaded } from '@/common/hooks/use-loaded';
import { clockOffset } from '@/common/hooks/use-server-time';
import { fetchMyTickets } from '@/common/services/my-tickets';

/** With how far this device's clock is off, taken the moment the answer arrives. */
const load = async () => {
  const mine = await fetchMyTickets();
  return { mine, offset: clockOffset(mine.now) };
};
const nobodyYet = () => Promise.resolve(null);

/** Everything the signed-in person has bought or is buying; null while nobody is. */
export const useMyTickets = (signedIn: boolean) => useLoaded(useCallback(() => (signedIn ? load() : nobodyYet()), [signedIn]));
