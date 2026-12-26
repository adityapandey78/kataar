'use client';
import { useRouter } from 'next/navigation';
import { announceDone } from '@/common/helpers/announce-result';
import { signInPath } from '@/common/helpers/sign-in-path';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { holdMessages } from '@/modules/event/helpers/event-messages';
import { holdFailureHandler } from '@/modules/event/helpers/hold-failure';
import { countTickets, toStandingRequest } from '@/modules/event/helpers/selection';
import { placeHold, seatIdsAt } from '@/modules/event/services/event-api';
import type { UseHoldTicketsOptions } from '@/modules/event/types/hooks';

/** What the toast is about: a hold that worked takes the place of one that did not. */
const HOLDING = {};

export const useHoldTickets = ({
  storeSlug,
  sales,
  buyerSelection,
  ownTickets,
  runWithCheck,
  signedOut,
  setIsHolding,
  setError,
}: UseHoldTicketsOptions): (() => Promise<void>) => {
  const router = useRouter();
  // ponytail: whoever opens the event in a new tab, or comes back tomorrow by its link, counts as not from Explore. A note that lasts longer would have to be asked for
  const fromExplore = useLastExplore() !== null;
  const { event, waitingRoom } = sales;
  const { seatMap, selection, summary } = buyerSelection.seats;

  const signInToHold = () => {
    buyerSelection.saveForSignIn();
    router.push(signInPath(storeSlug, `/${storeSlug}/events/${event.id}#sections`));
  };
  const handleFailure = holdFailureHandler({
    sales,
    buyerSelection,
    ownTickets,
    toastSubject: HOLDING,
    signInToHold,
    setError,
  });

  return async () => {
    if (signedOut) {
      return signInToHold();
    }
    setIsHolding(true);
    setError(null);
    ownTickets.setHoldRefusal(null);
    try {
      const request = {
        seatIds: await seatIdsAt(storeSlug, event.id, seatMap, selection.seats),
        generalAdmission: toStandingRequest(selection),
        expectedTotalMinor: summary.totalMinor,
        ...(fromExplore && { fromExplore }),
      };
      const { id, expiresAt } = await runWithCheck((check) =>
        placeHold(storeSlug, event.id, request, { admission: waitingRoom.admission, check }),
      );
      announceDone(HOLDING, holdMessages(event, countTickets(selection)), expiresAt);
      router.push(`/${storeSlug}/checkout/${id}`); // stays busy until the page changes
    } catch (failure) {
      setIsHolding(false);
      handleFailure(failure);
    }
  };
};
