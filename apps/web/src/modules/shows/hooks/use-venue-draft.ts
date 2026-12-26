'use client';
import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useAction } from '@/common/hooks/use-action';
import { NEW_VENUE_FIELD } from '@/modules/shows/constants/form';
import { filterErrors, hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { EMPTY_VENUE, toVenueBody, validateVenue } from '@/modules/shows/helpers/venue-form';
import { venueSaved } from '@/modules/shows/helpers/venue-messages';
import { createVenue, fetchVenues } from '@/modules/shows/services/venues-api';
import type { VenueDraftOptions } from '@/modules/shows/types/hooks';
import type { Venue } from '@/modules/shows/types/services';

const VENUE_PREFIX = 'venue:';

export const useVenueDraft = ({
  chosenVenueId,
  loadedVenues,
  loadError,
  onRetryVenues,
  change,
  shownErrors: { containerRef, isTouched, leaveField, setTouchedFields, showErrors },
}: VenueDraftOptions) => {
  const [addedVenues, setAddedVenues] = useState<Venue[]>([]);
  const [venueForm, setVenueForm] = useState(EMPTY_VENUE);
  const [isAdding, setIsAdding] = useState(false);
  const saving = useAction();

  const venues = mergeVenues(addedVenues, loadedVenues);
  const venue = venues?.find(({ id }) => id === chosenVenueId) ?? null;
  const hasNoneToChoose = venues ? venues.length === 0 : loadError !== null;
  const isFormOpen = isAdding || (!venue && hasNoneToChoose);
  const errors = validateVenue(venueForm);
  const focusIn = (selector: string) =>
    containerRef.current?.querySelector<HTMLElement>(selector)?.focus();

  const openForm = () => {
    flushSync(() => {
      setIsAdding(true);
      change({ venueId: null });
    });
    focusIn('input');
  };
  const closeForm = () => {
    flushSync(() => setIsAdding(false));
    focusIn('input');
  };
  const chooseVenue = (venueId: string) => {
    change({ venueId });
    setIsAdding(false);
  };
  const saveVenue = async () => {
    if (!hasNoErrors(errors)) {
      return showErrors(NEW_VENUE_FIELD);
    }
    await saving.run(async () => {
      const savedVenue = { ...(await createVenue(toVenueBody(venueForm))), hasMap: false };
      // Drawn at once, so that the keyboard can move to the new venue in the list
      flushSync(() => {
        setAddedVenues((others) => [savedVenue, ...others]);
        change({ venueId: savedVenue.id });
        setVenueForm(EMPTY_VENUE);
        setIsAdding(false);
      });
      focusIn('input[name="venue"]:checked');
      setTouchedFields((fields) => new Set([...fields].filter((field) => !isVenueField(field))));
      // Other pages show them too
      void onRetryVenues();
    }, venueSaved(venueForm.name.trim()));
  };
  return {
    venues,
    venue,
    setAddedVenues,
    venueForm,
    setVenueForm,
    isFormOpen,
    isChanged: JSON.stringify(venueForm) !== JSON.stringify(EMPTY_VENUE),
    errors: filterErrors(
      errors,
      (field) => isTouched(NEW_VENUE_FIELD) || isTouched(VENUE_PREFIX + field),
    ),
    leaveVenueField: (field: string) => leaveField(VENUE_PREFIX + field),
    openForm,
    closeForm,
    chooseVenue,
    saveVenue,
    isSaving: saving.busy,
    saveError: saving.error,
  };
};

const isVenueField = (field: string) => field === NEW_VENUE_FIELD || field.startsWith(VENUE_PREFIX);

/** Undefined while nothing has loaded and nothing was added. */
const mergeVenues = (added: Venue[], loaded: Venue[] | undefined): Venue[] | undefined => {
  if (!loaded && added.length === 0) {
    return undefined;
  }
  const addedIds = new Set(added.map(({ id }) => id));
  return [...added, ...(loaded ?? []).filter(({ id }) => !addedIds.has(id))];
};

export const useVenuesOnReturn = (
  isWaitingForAddress: boolean,
  setVenues: Dispatch<SetStateAction<Venue[]>>,
) => {
  useEffect(() => {
    if (!isWaitingForAddress) {
      return;
    }
    const refetchVenues = () => {
      // Without an answer the check goes on asking for the address, which is no harm
      if (document.visibilityState === 'visible') {
        fetchVenues().then(setVenues, () => undefined);
      }
    };
    document.addEventListener('visibilitychange', refetchVenues);
    return () => document.removeEventListener('visibilitychange', refetchVenues);
  }, [isWaitingForAddress, setVenues]);
};
