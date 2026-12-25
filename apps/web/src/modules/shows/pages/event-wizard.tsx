'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { type MouseEvent, type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  DATE_SCOPE,
  EVENT_ERROR,
  EXPLORE_STATE,
  LISTING_POINT,
  type Picture,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { ConfirmDialog } from '@/common/components/dialog';
import { People } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { Poster } from '@/common/components/poster';
import { ActionLink } from '@/common/components/text-button';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { formatDateTime, formatDay, formatDayTime } from '@/common/helpers/format';
import { announceDone, announceFailed, reasonFor } from '@/common/helpers/operation';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { ApiError, isUnanswered, messageOf } from '@/common/services/api';
import { DetailsStep } from '@/modules/shows/components/details-step';
import { ListingCheck } from '@/modules/shows/components/listing-check';
import { NewVenue } from '@/modules/shows/components/new-venue';
import { PeopleFields } from '@/modules/shows/components/people-fields';
import { ReviewStep } from '@/modules/shows/components/review-step';
import { StepsBar } from '@/modules/shows/components/steps-bar';
import { TicketsStep } from '@/modules/shows/components/tickets-step';
import { VenueStep } from '@/modules/shows/components/venue-step';
import { VenueHint } from '@/modules/shows/components/visit-fields';
import { NEW_VENUE_FIELD, TIMES_SHAPE } from '@/modules/shows/constants/form';
import { putOnSale } from '@/modules/shows/constants/put-on-sale';
import { SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import {
  errorsIn,
  type EventForm,
  eventKindOf,
  isEmpty,
  only,
  openingOf,
  reachable,
  type Step,
  STEP,
  STEPS,
  toBody,
  zoneOf,
} from '@/modules/shows/helpers/event-form';
import { endTimeOf, startOf } from '@/modules/shows/helpers/form-times';
import { cardOfForm } from '@/modules/shows/helpers/listing-card';
import { listingOfForm } from '@/modules/shows/helpers/listing-check';
import { type News, tell } from '@/modules/shows/helpers/news';
import { type PeopleForm, withPicture } from '@/modules/shows/helpers/people-form';
import { changesSaved, draftSaved, onSale, venueSaved } from '@/modules/shows/helpers/says';
import { datesOf } from '@/modules/shows/helpers/series-form';
import { typeLabel } from '@/modules/shows/helpers/type-choice';
import {
  EMPTY_VENUE,
  toVenueBody,
  venueErrors,
  type VenueForm,
} from '@/modules/shows/helpers/venue-form';
import { venueWords } from '@/modules/shows/helpers/visit-form';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { usePictureUpload, usePictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import { useVideoUpload } from '@/modules/shows/hooks/use-video-upload';
import { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import {
  changeShow,
  createShow,
  createVenue,
  fetchVenues,
  publishShow,
  type Setup,
  type Venue,
} from '@/modules/shows/services/shows-api';
import type { StepProps } from '@/modules/shows/types';

export const HEADINGS: Readonly<Record<Step, string>> = {
  [STEP.DETAILS]: 'Your event',
  [STEP.VENUE]: 'Where is it?',
  [STEP.TICKETS]: 'What does it cost?',
  [STEP.REVIEW]: 'Ready?',
};
/** A pause in typing this long, and the drawing follows the name. */
const REDRAW_MS = 600;
const NO_NAME = 'Your event';

interface FrameProps {
  title: ReactNode;
  /** What the poster is drawn from, and what it says. */
  seed: string;
  name?: string;
  picture?: Picture | null;
  /** Under the poster. */
  caption?: ReactNode;
  bar: ReactNode;
  heading: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

/** The page around every step: the way out, how far along it is, and the poster that comes of it. */
export const WizardPage = ({
  title,
  seed,
  name,
  picture,
  caption,
  bar,
  heading,
  headingRef,
  children,
}: FrameProps) => (
  <Page showId={seed}>
    <div className="grid gap-x-20 lg:grid-cols-[minmax(0,42rem)_minmax(0,20rem)] lg:justify-between">
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it only keeps the keyboard where it is */}
      <div className="min-w-0" onMouseDown={keepField}>
        <div className="mb-4 flex items-center justify-between gap-6">
          <h1 className="min-w-0 truncate text-lg font-bold">{title}</h1>
          <ActionLink href="/dashboard/shows">Cancel</ActionLink>
        </div>
        {bar}
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="display mt-9 mb-8 text-[clamp(3rem,13vw,4rem)] outline-none lg:mt-12 lg:text-[5rem]"
        >
          {heading}
        </h2>
        {children}
      </div>
      <aside aria-label="Its poster" className="max-lg:hidden">
        <div className="sticky top-10">
          <Poster seed={seed} name={name} picture={picture} className="aspect-[4/5] w-full" />
          {caption}
        </div>
      </aside>
    </div>
  </Page>
);

interface Props {
  title: string;
  /** Over the first step: what is filled in already, and what is not. */
  note?: string;
  initial: EventForm;
  /** The draft that is changed, as it was opened; null for a new event. */
  draft: Pick<Setup, 'id' | 'version' | 'startsAt' | 'seriesId' | 'isPass'> | null;
  /** So many coming dates of its series are drafts, this one included. */
  drafts?: number;
  /** One date of the series that this event will be a pass for. */
  passFor?: string;
  venues: Venue[] | undefined;
  venuesError: string | null;
  onRetryVenues(): unknown;
}

export const EventWizard = ({
  title,
  note,
  initial,
  draft,
  drafts = 1,
  passFor,
  venues: loaded,
  venuesError,
  onRetryVenues,
}: Props) => {
  const router = useRouter();
  const asked = useSearchParams().get('step');
  const { account } = useAccount();
  const [form, setForm] = useState(initial);
  const [added, setAdded] = useState<Venue[]>([]);
  const [venueForm, setVenueForm] = useState<VenueForm>(EMPTY_VENUE);
  const [adding, setAdding] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<{ words: string; lookUnderDrafts: boolean } | null>(null);
  const saving = useAction();
  // What its toasts are about: one that says it was not saved goes once it is, also under another name
  const [about] = useState(() => ({}));
  const savingVenue = useAction();
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);

  const venues =
    loaded || added.length > 0
      ? [...added, ...(loaded ?? []).filter(({ id }) => !added.some((venue) => venue.id === id))]
      : undefined;
  const venue = venues?.find(({ id }) => id === form.venueId) ?? null;
  const whichDates = useWhichDates(draft ? formatDay(draft.startsAt, zoneOf(venue)) : '', drafts);
  const step = reachable(asked, form, venue, now);
  const last = reachable('review', form, venue, now);
  const at = STEPS.indexOf(step);
  const formOpen =
    adding || (!venue && (venues?.length === 0 || (venuesError !== null && !venues)));

  const venueDirty = JSON.stringify(venueForm) !== JSON.stringify(EMPTY_VENUE);
  const eventDirty = JSON.stringify(form) !== JSON.stringify(initial);
  const change: StepProps['change'] = (part) =>
    setForm((current) => ({ ...current, ...(typeof part === 'function' ? part(current) : part) }));
  const upload = usePictureUpload((poster) => change({ poster }));
  const film = useVideoUpload((video) => change({ video }));
  const changePeople = (next: (now: PeopleForm) => PeopleForm) =>
    setForm((current) => ({ ...current, people: next(current.people) }));
  const pictures = usePictureUploads((key, picture) =>
    changePeople((now) => withPicture(now, key, picture)),
  );
  const onTheWay = upload.progress !== null || film.progress !== null || pictures.onTheWay;
  const guard = useLeaveGuard(eventDirty || venueDirty || onTheWay);

  // The address may ask for a step that cannot be shown yet. Left alone, it would jump there once it can.
  useEffect(() => {
    if (asked !== null && asked !== step) {
      window.history.replaceState(window.history.state, '', addressOf(step));
    }
  }, [asked, step]);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) {
      return;
    }
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const leaveField = (field: string) =>
    setLeft((fields) => (fields.has(field) ? fields : new Set(fields).add(field)));
  const errors = only(
    errorsIn(step, form, venue, now),
    (field) => left.has(step) || left.has(field),
  );
  const errorsOfVenue = only(
    venueErrors(venueForm),
    (field) => left.has(NEW_VENUE_FIELD) || left.has(`venue:${field}`),
  );

  /** Says everything that is wrong, and goes to the first of it. */
  const showErrors = (what: string) => {
    flushSync(() => leaveField(what));
    body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-wrong]')?.focus();
  };
  const goTo = (next: Step) => {
    // Back to where one came from is the browser's Back, so that Back never goes round in circles
    if (window.history.state?.from === next) {
      window.history.back();
    } else {
      window.history.pushState({ inside: true, from: step }, '', addressOf(next));
    }
  };
  const goOn = () => {
    const moment = Date.now();
    setNow(moment);
    if (isEmpty(errorsIn(step, form, venue, moment))) {
      return goTo(STEPS[at + 1]!);
    }
    if (step === STEP.VENUE && formOpen) {
      flushSync(() => leaveField(NEW_VENUE_FIELD));
    }
    showErrors(step);
  };

  // Its address is added in another tab, and is here as soon as they are back
  const waitsForAddress = step === STEP.REVIEW && venue?.address === null;
  useEffect(() => {
    if (!waitsForAddress) {
      return;
    }
    const back = () => {
      // Without an answer the check goes on asking for the address, which is no harm
      if (document.visibilityState === 'visible') {
        fetchVenues().then(setAdded, () => undefined);
      }
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [waitsForAddress]);

  const saveVenue = async () => {
    if (!isEmpty(venueErrors(venueForm))) {
      return showErrors(NEW_VENUE_FIELD);
    }
    await savingVenue.run(async () => {
      const saved = { ...(await createVenue(toVenueBody(venueForm))), hasMap: false };
      // Drawn at once, so that the keyboard can move to the new venue in the list
      flushSync(() => {
        setAdded((others) => [saved, ...others]);
        change({ venueId: saved.id });
        setVenueForm(EMPTY_VENUE);
        setAdding(false);
      });
      body.current?.querySelector<HTMLElement>('input[name="venue"]:checked')?.focus();
      setLeft(
        (fields) =>
          new Set(
            [...fields].filter((field) => field !== NEW_VENUE_FIELD && !field.startsWith('venue:')),
          ),
      );
      // Other pages show them too
      void onRetryVenues();
    }, venueSaved(venueForm.name.trim()));
  };

  const closeVenueForm = () => {
    flushSync(() => setAdding(false));
    body.current?.querySelector('input')?.focus();
  };

  const finish = ({ id, news }: { id: string; news: News }) => {
    tell(id, news);
    guard.release();
    router.replace(`/dashboard/shows/${id}`);
  };
  const save = async (publish: boolean) => {
    if (!venue) {
      return;
    }
    const moment = Date.now();
    setNow(moment);
    // A time may have passed since its step was finished
    const unfinished = reachable('review', form, venue, moment);
    if (unfinished !== STEP.REVIEW) {
      setAsking(false);
      return leaveField(unfinished);
    }
    setRefusal(null);
    await saving.run(
      () =>
        whichDates.ask(async (which): Promise<{ id: string; news: News }> => {
          let saved: Pick<Setup, 'id' | 'version'> | null = draft;
          const says = isNew ? draftSaved(name) : changesSaved(name);
          try {
            const sent = toBody(form, venue);
            if (saved === null) {
              saved = await createShow({ ...sent, passFor });
            } else if (eventDirty) {
              saved = await changeShow(saved, sent, which);
            }
          } catch (error) {
            setAsking(false);
            if (error instanceof ApiError && error.code === EVENT_ERROR.STARTS_IN_PAST) {
              // Its clock counts, not this one: by that clock the start is over, which leads back to the first step
              setNow(startOf(form, zoneOf(venue))!);
              leaveField('details');
            } else {
              announceFailed(about, says, error);
              setRefusal({
                words: reasonFor(error, says, messageOf),
                lookUnderDrafts: isNew && isUnanswered(error),
              });
            }
            throw error; // there is no page to go to
          }
          if (!publish) {
            announceDone(about, says, saved);
            return {
              id: saved.id,
              news: { kind: isNew ? SAVE_OUTCOME.DRAFT : SAVE_OUTCOME.CHANGED },
            };
          }
          const sale = onSale(
            name,
            opening === null
              ? null
              : formatDayTime(new Date(opening).toISOString(), venue.timezone),
          );
          try {
            await publishShow(
              saved.id,
              saved.version,
              dates > 1 ? DATE_SCOPE.ALL_COMING : undefined,
            );
            announceDone(about, sale, saved);
            return { id: saved.id, news: { kind: SAVE_OUTCOME.ON_SALE } };
          } catch (error) {
            announceFailed(about, sale, error);
            return { id: saved.id, news: { kind: SAVE_OUTCOME.NOT_ON_SALE, error } };
          }
        }),
      undefined,
      { leave: finish },
    );
  };

  const name = form.name.trim();
  const seed = useSettled(name) || NO_NAME;
  const posterSeed = draft?.id ?? seed;
  const opening = venue && openingOf(form, venue.timezone);
  const isNew = draft === null;
  const isPass = passFor !== undefined || draft?.isPass === true;
  const drawnLater = isNew && form.poster === null;
  const dates = form.shape === TIMES_SHAPE.SERIES ? datesOf(form).length : 1;
  return (
    <>
      <WizardPage
        title={title}
        seed={posterSeed}
        name={name || NO_NAME}
        picture={form.poster}
        caption={
          <>
            <p className="mt-5 min-h-6 font-bold">{typeLabel(form.type)}</p>
            {drawnLater && <ArtworkNote />}
          </>
        }
        bar={<StepsBar step={step} last={last} onStep={goTo} />}
        heading={step === STEP.VENUE ? venueWords(eventKindOf(form)).heading : HEADINGS[step]}
        headingRef={heading}
      >
        <div ref={body} className="grid gap-6">
          {step === STEP.DETAILS && note && <Notice>{note}</Notice>}
          {step === STEP.DETAILS && (
            <DetailsStep
              form={form}
              inSeries={isPass || draft?.seriesId != null}
              isPass={isPass}
              seed={posterSeed}
              upload={upload}
              film={film}
              people={
                <PeopleFields
                  people={form.people}
                  pictures={pictures}
                  errors={errors}
                  onChange={changePeople}
                  leaveField={leaveField}
                />
              }
              errors={errors}
              change={change}
              leaveField={leaveField}
              hourCycle={account.preferences.hourCycle}
            />
          )}
          {step === STEP.VENUE && <VenueHint event={eventKindOf(form)} />}
          {step === STEP.VENUE && (
            <VenueStep
              venues={venues}
              loadError={venuesError}
              onRetry={onRetryVenues}
              chosen={form.venueId}
              error={errors.venue && (formOpen ? 'Save this venue first.' : errors.venue)}
              onChoose={(venueId) => {
                change({ venueId });
                setAdding(false);
              }}
              onAdd={() => {
                flushSync(() => {
                  setAdding(true);
                  change({ venueId: null });
                });
                body.current?.querySelector('input')?.focus();
              }}
              adding={
                formOpen ? (
                  <>
                    <h3 className="text-2xl font-bold tracking-[-0.02em]">New venue</h3>
                    <NewVenue
                      form={venueForm}
                      errors={errorsOfVenue}
                      ownCities={(venues ?? []).map(({ city }) => city)}
                      busy={savingVenue.busy}
                      error={savingVenue.error}
                      onChange={setVenueForm}
                      leaveField={(field) => leaveField(`venue:${field}`)}
                      onSave={() => void saveVenue()}
                      onCancel={venues && venues.length > 0 ? closeVenueForm : null}
                    />
                  </>
                ) : undefined
              }
            />
          )}
          {step === STEP.TICKETS && venue && (
            <TicketsStep
              form={form}
              setForm={setForm}
              venue={venue}
              errors={errors}
              change={change}
              leaveField={leaveField}
              hourCycle={account.preferences.hourCycle}
            />
          )}
          {step === STEP.REVIEW && venue && (
            <ReviewStep
              form={form}
              isPass={isPass}
              venue={venue}
              seed={posterSeed}
              note={drawnLater && <ArtworkNote />}
              onChange={goTo}
              check={
                <ListingCheck
                  as="h3"
                  listing={listingOfForm(form, venue)}
                  card={cardOfForm(form, venue, posterSeed)}
                  now={new Date(now).toISOString()}
                  hourCycle={account.preferences.hourCycle}
                  // In another tab, so that what was typed stays here
                  wayTo={(point) =>
                    point === LISTING_POINT.ADDRESS
                      ? { href: `/dashboard/shows/venues/${venue.id}`, newTab: true }
                      : { press: () => goTo(STEP.DETAILS) }
                  }
                  onEnd={async (time) => change({ endTime: time ?? endTimeOf(form) })}
                  onAllAges={async () => change({ allAges: true, minAge: '' })}
                />
              }
            />
          )}
        </div>
        {refusal && (
          <div className="mt-8">
            <Notice
              tone={NOTICE_TONE.FAILED}
              action={
                // In another tab, so that what was typed stays here
                refusal.lookUnderDrafts && (
                  <ActionLink href="/dashboard/shows?when=draft" target="_blank" rel="noreferrer">
                    Open Drafts
                  </ActionLink>
                )
              }
            >
              {refusal.words}
            </Notice>
          </div>
        )}
        {step === STEP.REVIEW && (upload.progress ?? upload.error) && (
          <output className="mt-8 block text-lg">
            {upload.progress
              ? 'Your poster is still on its way. You can save as soon as it is here.'
              : 'Your poster did not arrive. Choose it again under Details, or go on without it.'}
          </output>
        )}
        {step === STEP.REVIEW && (film.progress ?? film.error) && (
          <output className="mt-8 block text-lg">
            {film.progress
              ? 'Your video is still on its way. You can save as soon as it is ready.'
              : 'Your video did not arrive. Choose it again under Details, or go on without it.'}
          </output>
        )}
        {step === STEP.REVIEW && pictures.onTheWay && (
          <output className="mt-8 block text-lg">
            A picture for the names on stage is still on its way. You can save as soon as it is
            here.
          </output>
        )}
        {step === STEP.REVIEW && pictures.failed && (
          <output className="mt-8 block text-lg">
            A picture for the names on stage did not arrive. Choose it again under Details, or go on
            without it.
          </output>
        )}
        <div className="step-buttons flex-wrap">
          {at > 0 && (
            <Button
              tone={BUTTON_TONE.QUIET}
              disabled={saving.busy}
              onClick={() => goTo(STEPS[at - 1]!)}
            >
              Back
            </Button>
          )}
          {step === STEP.REVIEW ? (
            <>
              <Button
                tone={drafts > 1 ? BUTTON_TONE.PLAIN : BUTTON_TONE.QUIET}
                className="ml-auto"
                busy={saving.busy && !asking}
                disabled={onTheWay}
                onClick={() => void save(false)}
              >
                {isNew ? 'Save as draft' : 'Save changes'}
              </Button>
              {/* Of several drafts it would be unclear what goes on sale, and with which changes. They go from the event's page. */}
              {drafts === 1 && (
                <Button
                  className="max-sm:grow"
                  disabled={saving.busy || onTheWay}
                  onClick={() => setAsking(true)}
                >
                  <People />
                  Put on sale
                </Button>
              )}
            </>
          ) : (
            <Button className="ml-auto max-sm:grow" onClick={goOn}>
              Continue
            </Button>
          )}
        </div>
      </WizardPage>
      <ConfirmDialog
        open={asking}
        {...putOnSale(
          name,
          venue && opening !== null
            ? formatDateTime(new Date(opening).toISOString(), venue.timezone)
            : null,
          form.onExplore ? null : EXPLORE_STATE.OFF,
          dates,
        )}
        cancelLabel="Not yet"
        busy={saving.busy}
        onConfirm={() => void save(true)}
        onCancel={() => setAsking(false)}
      />
      {whichDates.question}
      <ConfirmDialog
        open={guard.asking}
        danger
        title="Leave without saving?"
        body="What you typed for this event will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={guard.leave}
        onCancel={guard.stay}
      />
    </>
  );
};

/** The drawing follows the name until the event has an id of its own. */
const ArtworkNote = () => (
  <p className="mt-1 text-[0.9375rem] text-mute">The final artwork is drawn when you save.</p>
);

/**
 * Pressing a button must not leave the field first: an error would appear under that field, move the button away from
 * under the pointer, and the press would hit nothing.
 */
const keepField = (event: MouseEvent) => {
  if (event.target instanceof Element && event.target.closest('button')) {
    event.preventDefault();
  }
};

/** With what else it says: which event a pass is for, or which one this copies. */
const addressOf = (step: Step): string => {
  const { pathname, search } = window.location;
  const says = new URLSearchParams(search);
  if (step === STEP.DETAILS) {
    says.delete('step');
  } else {
    says.set('step', step);
  }
  return says.size > 0 ? `${pathname}?${says}` : pathname;
};

/** The value once it has stopped changing. */
const useSettled = (value: string): string => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), REDRAW_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
};
