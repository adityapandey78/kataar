import { LISTING_POINT } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { DetailsStep } from '@/modules/shows/components/details-step';
import { ListingCheck } from '@/modules/shows/components/listing-check';
import { NewVenue } from '@/modules/shows/components/new-venue';
import { PeopleFields } from '@/modules/shows/components/people-fields';
import { ReviewStep } from '@/modules/shows/components/review-step';
import { TicketsStep } from '@/modules/shows/components/tickets-step';
import { VenueStep } from '@/modules/shows/components/venue-step';
import { VenueHint } from '@/modules/shows/components/visit-fields';
import { STEP } from '@/modules/shows/constants/wizard-step';
import { getEndTime } from '@/modules/shows/helpers/form-times';
import { createCardFromForm } from '@/modules/shows/helpers/listing-card';
import { createListingFromForm } from '@/modules/shows/helpers/listing-check';
import { getEventKind } from '@/modules/shows/helpers/type-form';
import type { VenueChoiceProps, WizardStepProps } from '@/modules/shows/types/components';

export const WizardStep = (props: WizardStepProps) => {
  const { step, note, wizard, venueDraft, seed, isPass, inSeries, posterNote } = props;
  const { errors, leaveField, now, onStep } = props;
  const { form, setForm, change, changePeople } = wizard;
  const { venue } = venueDraft;
  const { hourCycle } = useAccount().account.preferences;
  switch (step) {
    case STEP.DETAILS:
      return (
        <>
          {note && <Notice>{note}</Notice>}
          <DetailsStep
            form={form}
            errors={errors}
            change={change}
            leaveField={leaveField}
            hourCycle={hourCycle}
            seed={seed}
            isPass={isPass}
            inSeries={inSeries}
            posterUpload={wizard.posterUpload}
            videoUpload={wizard.videoUpload}
            people={
              <PeopleFields
                people={form.people}
                pictures={wizard.personPictures}
                errors={errors}
                onChange={changePeople}
                leaveField={leaveField}
              />
            }
          />
        </>
      );
    case STEP.VENUE:
      return (
        <>
          <VenueHint event={getEventKind(form)} />
          <VenueChoice {...props} />
        </>
      );
    case STEP.TICKETS:
      return (
        venue && (
          <TicketsStep
            form={form}
            setForm={setForm}
            venue={venue}
            errors={errors}
            change={change}
            leaveField={leaveField}
            hourCycle={hourCycle}
          />
        )
      );
    case STEP.REVIEW:
      return (
        venue && (
          <ReviewStep
            form={form}
            isPass={isPass}
            venue={venue}
            seed={seed}
            posterNote={posterNote}
            onStep={onStep}
            listingCheck={
              <ListingCheck
                as="h3"
                listing={createListingFromForm(form, venue)}
                card={createCardFromForm(form, venue, seed)}
                now={new Date(now).toISOString()}
                hourCycle={hourCycle}
                // In another tab, so that what was typed stays here
                getFixTarget={(point) =>
                  point === LISTING_POINT.ADDRESS
                    ? { href: `${ROUTE.VENUES}/${venue.id}`, newTab: true }
                    : { press: () => onStep(STEP.DETAILS) }
                }
                onEnd={async (time) => change({ endTime: time ?? getEndTime(form) })}
                onAllAges={async () => change({ allAges: true, minAge: '' })}
              />
            }
          />
        )
      );
  }
};

const VenueChoice = ({
  wizard: { form },
  venueDraft,
  venuesError,
  onRetryVenues,
  errors,
}: VenueChoiceProps) => {
  const { venues, isFormOpen, closeForm } = venueDraft;
  const hasVenues = venues !== undefined && venues.length > 0;
  return (
    <VenueStep
      venues={venues}
      loadError={venuesError}
      onRetry={onRetryVenues}
      chosenVenueId={form.venueId}
      error={errors.venue && (isFormOpen ? 'Save this venue first.' : errors.venue)}
      onChoose={venueDraft.chooseVenue}
      onAdd={venueDraft.openForm}
      newVenueForm={
        isFormOpen ? (
          <>
            <h3 className="text-2xl font-bold tracking-[-0.02em]">New venue</h3>
            <NewVenue
              form={venueDraft.venueForm}
              errors={venueDraft.errors}
              ownCities={(venues ?? []).map(({ city }) => city)}
              busy={venueDraft.isSaving}
              error={venueDraft.saveError}
              onChange={venueDraft.setVenueForm}
              leaveField={venueDraft.leaveVenueField}
              onSave={() => void venueDraft.saveVenue()}
              onCancel={hasVenues ? closeForm : null}
            />
          </>
        ) : undefined
      }
    />
  );
};
