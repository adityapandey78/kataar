'use client';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { EXPLORE_STATE } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { Notice } from '@/common/components/notice';
import { ActionLink } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { formatDateTime } from '@/common/helpers/format';
import { LeaveDialog } from '@/modules/shows/components/leave-dialog';
import { StepsBar } from '@/modules/shows/components/steps-bar';
import { UploadNotes } from '@/modules/shows/components/upload-notes';
import { WizardButtons } from '@/modules/shows/components/wizard-buttons';
import { STEP_HEADINGS, WizardPage } from '@/modules/shows/components/wizard-page';
import { WizardStep } from '@/modules/shows/components/wizard-step';
import { NEW_VENUE_FIELD } from '@/modules/shows/constants/form';
import { STEP, STEPS } from '@/modules/shows/constants/wizard-step';
import { validateStep } from '@/modules/shows/helpers/event-errors';
import { filterErrors, hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { putOnSaleQuestion } from '@/modules/shows/helpers/put-on-sale-text';
import { typeLabel } from '@/modules/shows/helpers/type-choice';
import { getEventKind } from '@/modules/shows/helpers/type-form';
import { getVenueTexts } from '@/modules/shows/helpers/visit-form';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { useSaveEvent } from '@/modules/shows/hooks/use-save-event';
import { useSettledValue } from '@/modules/shows/hooks/use-settled-value';
import { useShownErrors } from '@/modules/shows/hooks/use-touched-fields';
import { useVenueDraft, useVenuesOnReturn } from '@/modules/shows/hooks/use-venue-draft';
import { useWizardForm } from '@/modules/shows/hooks/use-wizard-form';
import { useWizardSteps } from '@/modules/shows/hooks/use-wizard-steps';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { SaveRefusal } from '@/modules/shows/types/hooks';
import type { EventWizardProps } from '@/modules/shows/types/pages';
import type { Venue } from '@/modules/shows/types/services';

/** A pause in typing this long, and the drawing follows the name. */
const REDRAW_MS = 600;
const NO_NAME = 'Your event';

export const EventWizard = ({
  title,
  note,
  initial,
  draft,
  draftCount = 1,
  passFor,
  venues: loadedVenues,
  venuesError = null,
  onRetryVenues = () => undefined,
}: EventWizardProps) => {
  const wizard = useWizardForm(initial);
  const { form, change, isChanged, isUploading } = wizard;
  const shownErrors = useShownErrors();
  const { containerRef, isTouched, leaveField, showErrors } = shownErrors;
  const venueDraft = useVenueDraft({
    chosenVenueId: form.venueId,
    loadedVenues,
    loadError: venuesError,
    onRetryVenues,
    change,
    shownErrors,
  });
  const { venue } = venueDraft;
  // Before the steps: both write to the browser's history when the page opens, the guard first
  const guard = useLeaveGuard(isChanged || venueDraft.isChanged || isUploading);
  const steps = useWizardSteps(form, venue);
  const { step, goToStep } = steps;
  useVenuesOnReturn(step === STEP.REVIEW && venue?.address === null, venueDraft.setAddedVenues);
  const saving = useSaveEvent({
    form,
    venue,
    isChanged,
    draft,
    draftCount,
    passFor,
    steps,
    leaveField,
    onSaved: guard.release,
  });

  const name = form.name.trim();
  const settledName = useSettledValue(name, REDRAW_MS) || NO_NAME;
  const seed = draft?.id ?? settledName;
  const isNew = draft === null;
  const isPass = passFor !== undefined || draft?.isPass === true;
  const posterNote = isNew && form.poster === null && <ArtworkNote />;

  const continueToNextStep = () => {
    if (hasNoErrors(validateStep(step, form, venue, steps.refreshNow()))) {
      return goToStep(STEPS[STEPS.indexOf(step) + 1]!);
    }
    if (step === STEP.VENUE && venueDraft.isFormOpen) {
      flushSync(() => leaveField(NEW_VENUE_FIELD));
    }
    showErrors(step);
  };
  return (
    <>
      <WizardPage
        title={title}
        seed={seed}
        name={name || NO_NAME}
        picture={form.poster}
        caption={<PosterCaption type={form.type} note={posterNote} />}
        bar={<StepsBar step={step} lastStep={steps.lastStep} onStep={goToStep} />}
        heading={
          step === STEP.VENUE ? getVenueTexts(getEventKind(form)).heading : STEP_HEADINGS[step]
        }
        headingRef={steps.headingRef}
      >
        <div ref={containerRef} className="grid gap-6">
          <WizardStep
            step={step}
            note={note}
            wizard={wizard}
            venueDraft={venueDraft}
            venuesError={venuesError}
            onRetryVenues={onRetryVenues}
            seed={seed}
            isPass={isPass}
            posterNote={posterNote}
            leaveField={leaveField}
            inSeries={isPass || draft?.seriesId != null}
            errors={filterErrors(
              validateStep(step, form, venue, steps.now),
              (field) => isTouched(step) || isTouched(field),
            )}
            now={steps.now}
            onStep={goToStep}
          />
        </div>
        {saving.refusal && <RefusalNotice refusal={saving.refusal} />}
        {step === STEP.REVIEW && <UploadNotes {...wizard} />}
        <WizardButtons
          step={step}
          isNew={isNew}
          draftCount={draftCount}
          isUploading={isUploading}
          isSaving={saving.isSaving}
          isAskingToPublish={saving.isAskingToPublish}
          onStep={goToStep}
          onContinue={continueToNextStep}
          onSave={() => void saving.save(false)}
          onPublish={() => saving.setIsAskingToPublish(true)}
        />
      </WizardPage>
      <PublishDialog form={form} venue={venue} saving={saving} />
      {saving.scopeQuestion}
      <LeaveDialog guard={guard} body="What you typed for this event will be lost." />
    </>
  );
};

const PublishDialog = ({
  form,
  venue,
  saving: { opensAt, dateCount, isSaving, save, isAskingToPublish, setIsAskingToPublish },
}: {
  form: EventForm;
  venue: Venue | null;
  saving: ReturnType<typeof useSaveEvent>;
}) => (
  <ConfirmDialog
    open={isAskingToPublish}
    {...putOnSaleQuestion(
      form.name.trim(),
      venue && opensAt && formatDateTime(opensAt, venue.timezone),
      form.onExplore ? null : EXPLORE_STATE.OFF,
      dateCount,
    )}
    cancelLabel="Not yet"
    busy={isSaving}
    onConfirm={() => void save(true)}
    onCancel={() => setIsAskingToPublish(false)}
  />
);

const RefusalNotice = ({ refusal: { text, lookUnderDrafts } }: { refusal: SaveRefusal }) => (
  <div className="mt-8">
    <Notice
      tone={NOTICE_TONE.FAILED}
      action={
        // In another tab, so that what was typed stays here
        lookUnderDrafts && (
          <ActionLink href={`${ROUTE.EVENTS}?when=draft`} target="_blank" rel="noreferrer">
            Open Drafts
          </ActionLink>
        )
      }
    >
      {text}
    </Notice>
  </div>
);

const PosterCaption = ({ type, note }: { type: EventForm['type']; note: ReactNode }) => (
  <>
    <p className="mt-5 min-h-6 font-bold">{typeLabel(type)}</p>
    {note}
  </>
);

/** The drawing follows the name until the event has an id of its own. */
const ArtworkNote = () => (
  <p className="mt-1 text-[0.9375rem] text-mute">The final artwork is drawn when you save.</p>
);
