'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PERMISSION } from '@kataar/shared';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { BackLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { LeaveDialog } from '@/modules/shows/components/leave-dialog';
import { NewVenue } from '@/modules/shows/components/new-venue';
import { ALL_FIELDS } from '@/modules/shows/constants/form';
import { filterErrors, hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { EMPTY_VENUE, toVenueBody, validateVenue } from '@/modules/shows/helpers/venue-form';
import { venueSaved } from '@/modules/shows/helpers/venue-messages';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { useShownErrors } from '@/modules/shows/hooks/use-touched-fields';
import { createVenue, venuesQuery } from '@/modules/shows/services/venues-api';

export const NewVenuePage = () =>
  useAccount().can(PERMISSION.CATALOG_WRITE) ? <CreateVenue /> : <NoAccess cannot="add venues" />;

const CreateVenue = () => {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY_VENUE);
  const { containerRef, isTouched, leaveField, showErrors } = useShownErrors();
  const { busy, error, run } = useAction();
  const { data: otherVenues, reload } = useApiQuery(venuesQuery);
  const guard = useLeaveGuard(JSON.stringify(form) !== JSON.stringify(EMPTY_VENUE));
  const errors = validateVenue(form);

  const save = async () => {
    if (!hasNoErrors(errors)) {
      return showErrors(ALL_FIELDS);
    }
    await run(() => createVenue(toVenueBody(form)).finally(reload), venueSaved(form.name.trim()), {
      navigate: ({ id }) => {
        guard.release();
        router.replace(`${ROUTE.VENUES}/${id}`);
      },
    });
  };
  return (
    <Page>
      <BackLink href={ROUTE.VENUES}>All venues</BackLink>
      <PageTitle>New venue</PageTitle>
      <div ref={containerRef} className="max-w-[42rem]">
        <NewVenue
          form={form}
          errors={filterErrors(errors, (field) => isTouched(ALL_FIELDS) || isTouched(field))}
          ownCities={(otherVenues ?? []).map(({ city }) => city)}
          busy={busy}
          error={error}
          onChange={setForm}
          leaveField={leaveField}
          onSave={() => void save()}
          onCancel={null}
        />
      </div>
      <LeaveDialog guard={guard} body="What you typed for this venue will be lost." />
    </Page>
  );
};
