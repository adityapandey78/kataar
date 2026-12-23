'use client';
import { ButtonLink } from '@/common/components/button';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Row, Rows } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { fetchVenues } from '@/modules/shows/services/shows-api';

export function VenuesPage() {
  const { can } = useAccount();
  const { data: venues, error, reload } = useLoaded(fetchVenues);
  const mayChange = can('catalog.write');
  return (
    <Page>
      <ActionLink href="/dashboard/shows">All events</ActionLink>
      <PageTitle>Venues</PageTitle>
      {mayChange && (
        <ButtonLink href="/dashboard/shows/venues/new" className="mb-8">
          Add a venue
        </ButtonLink>
      )}
      {!venues || error ? (
        <Waiting error={error} onRetry={reload} />
      ) : (
        <>
          {venues.length === 0 && <p className="border-t border-line py-10 text-xl">No venues yet.</p>}
          <Rows>
            {venues.map(({ id, name, city, capacity, hasMap }) => {
              const toDraw = mayChange && !hasMap;
              return (
                <Row
                  key={id}
                  title={name}
                  detail={[city, plural(capacity, 'place'), hasMap ? 'With a map' : 'No map yet'].filter(Boolean).join('. ')}
                  action={
                    <ActionLink href={`/dashboard/shows/venues/${id}`} aria-label={`${toDraw ? 'Draw the map of' : 'Open'} ${name}`}>
                      {toDraw ? 'Draw the map' : 'Open'}
                    </ActionLink>
                  }
                />
              );
            })}
          </Rows>
        </>
      )}
    </Page>
  );
}
