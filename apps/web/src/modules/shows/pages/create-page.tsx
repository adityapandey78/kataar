'use client';
import { useEffect, useState } from 'react';
import { NoAccess } from '@/common/components/no-access';
import { forgetEventName, keptEventName } from '@/common/helpers/named-event';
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
  const [initial] = useState(() => ({ ...EMPTY_EVENT, name: keptEventName() }));
  useEffect(forgetEventName, []);
  return <EventWizard title="Create event" initial={initial} draft={null} venues={venues} venuesError={error} onRetryVenues={reload} />;
}
