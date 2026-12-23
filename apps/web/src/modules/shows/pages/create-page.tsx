'use client';
import { NoAccess } from '@/common/components/no-access';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { EMPTY_EVENT } from '@/modules/shows/helpers/event-form';
import { EventWizard } from '@/modules/shows/pages/event-wizard';
import { fetchVenues } from '@/modules/shows/services/shows-api';

export function CreatePage() {
  return useAccount().can('catalog.write') ? <Create /> : <NoAccess cannot="create events" />;
}

function Create() {
  const { data: venues, error, reload } = useLoaded(fetchVenues);
  return <EventWizard title="Create event" initial={EMPTY_EVENT} draft={null} venues={venues} venuesError={error} onRetryVenues={reload} />;
}
