'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DATE_SCOPE, EVENT_ERROR } from '@kataar/shared';
import { ROUTE } from '@/common/constants/routes';
import { announceDone, announceFailed, reasonFor } from '@/common/helpers/announce-result';
import { formatDay, formatDayTime } from '@/common/helpers/format';
import { useAction } from '@/common/hooks/use-action';
import { isOutcomeUnknown, messageOf, codeOf } from '@/common/services/api';
import type { ActionMessages } from '@/common/types/helpers';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import { STEP } from '@/modules/shows/constants/wizard-step';
import { toEventBody } from '@/modules/shows/helpers/event-body';
import { findFirstUnfinishedStep } from '@/modules/shows/helpers/event-errors';
import { venueTimezone } from '@/modules/shows/helpers/event-form';
import { getStartMoment, toIso } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { rememberSaveOutcome } from '@/modules/shows/helpers/save-outcome';
import { getSeriesDates } from '@/modules/shows/helpers/series-form';
import { changesSaved, draftSaved, eventPutOnSale } from '@/modules/shows/helpers/show-messages';
import { useSeriesScope } from '@/modules/shows/hooks/use-series-scope';
import { changeShow, createShow, publishShow } from '@/modules/shows/services/shows-api';
import type { SavedEvent, SaveEventOptions, SaveRefusal } from '@/modules/shows/types/hooks';
import type { Setup, Venue, WhichDates } from '@/modules/shows/types/services';

export const useSaveEvent = ({
  form,
  venue,
  isChanged,
  draft,
  draftCount,
  passFor,
  steps: { setNow, refreshNow },
  leaveField,
  onSaved,
}: SaveEventOptions) => {
  const router = useRouter();
  const saving = useAction();
  // What its toasts are about: one that says it was not saved goes once it is, also under another name
  const [toastSubject] = useState(() => ({}));
  const [isAskingToPublish, setIsAskingToPublish] = useState(false);
  const [refusal, setRefusal] = useState<SaveRefusal | null>(null);
  const seriesScope = useSeriesScope(
    draft ? formatDay(draft.startsAt, venueTimezone(venue)) : '',
    draftCount,
  );

  const name = form.name.trim();
  const isNew = draft === null;
  const opensAt = toIso(venue && getOpeningMoment(form, venue.timezone));
  const dateCount = form.shape === TIMES_SHAPE.SERIES ? getSeriesDates(form).length : 1;
  const saveMessages = isNew ? draftSaved(name) : changesSaved(name);

  const sendForm = async (
    eventVenue: Venue,
    scope: WhichDates,
  ): Promise<Pick<Setup, 'id' | 'version'>> => {
    const body = toEventBody(form, eventVenue);
    if (draft === null) {
      return createShow({ ...body, passFor });
    }
    return isChanged ? changeShow(draft, body, scope) : draft;
  };

  const explainRefusal = (error: unknown, eventVenue: Venue) => {
    setIsAskingToPublish(false);
    if (codeOf(error) === EVENT_ERROR.STARTS_IN_PAST) {
      // Its clock counts, not this one: by that clock the start is over, which leads back to the first step
      setNow(getStartMoment(form, eventVenue.timezone)!);
      leaveField(STEP.DETAILS);
      return;
    }
    announceFailed(toastSubject, saveMessages, error);
    setRefusal({
      text: reasonFor(error, saveMessages, messageOf),
      lookUnderDrafts: isNew && isOutcomeUnknown(error),
    });
  };

  const openEvent = ({ id, outcome }: SavedEvent) => {
    rememberSaveOutcome(id, outcome);
    onSaved();
    router.replace(`${ROUTE.EVENTS}/${id}`);
  };

  const save = async (shouldPublish: boolean) => {
    if (!venue) {
      return;
    }
    // A time may have passed since its step was finished
    const unfinishedStep = findFirstUnfinishedStep(STEP.REVIEW, form, venue, refreshNow());
    if (unfinishedStep !== STEP.REVIEW) {
      setIsAskingToPublish(false);
      return leaveField(unfinishedStep);
    }
    setRefusal(null);
    const saveAndPublish = async (scope: WhichDates): Promise<SavedEvent> => {
      const saved = await sendForm(venue, scope).catch((error: unknown) => {
        explainRefusal(error, venue);
        throw error; // there is no page to go to
      });
      if (shouldPublish) {
        const messages = eventPutOnSale(name, opensAt && formatDayTime(opensAt, venue.timezone));
        return publishSaved(saved, messages, dateCount, toastSubject);
      }
      announceDone(toastSubject, saveMessages, saved);
      return {
        id: saved.id,
        outcome: { kind: isNew ? SAVE_OUTCOME.DRAFT : SAVE_OUTCOME.CHANGED },
      };
    };
    await saving.run(() => seriesScope.ask(saveAndPublish), undefined, { navigate: openEvent });
  };

  return {
    save,
    isSaving: saving.busy,
    refusal,
    isAskingToPublish,
    setIsAskingToPublish,
    scopeQuestion: seriesScope.question,
    opensAt,
    dateCount,
  };
};

/** The draft is saved by now, so a failure is told on its page. */
const publishSaved = async (
  { id, version }: Pick<Setup, 'id' | 'version'>,
  messages: ActionMessages,
  dateCount: number,
  toastSubject: object,
): Promise<SavedEvent> => {
  try {
    await publishShow(id, version, dateCount > 1 ? DATE_SCOPE.ALL_COMING : undefined);
    announceDone(toastSubject, messages, undefined);
    return { id, outcome: { kind: SAVE_OUTCOME.ON_SALE } };
  } catch (error) {
    announceFailed(toastSubject, messages, error);
    return { id, outcome: { kind: SAVE_OUTCOME.NOT_ON_SALE, error } };
  }
};
