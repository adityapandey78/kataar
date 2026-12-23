'use client';
import { useCallback } from 'react';
import { Page } from '@/common/components/page';
import { PageStatus } from '@/common/components/page-status';
import { PageTitle } from '@/common/components/page-title';
import { Panel, Row, Rows } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useLoaded } from '@/common/hooks/use-loaded';
import { orNull } from '@/common/services/api';
import { MapCanvas } from '@/modules/shows/components/map-canvas';
import { MapEditor } from '@/modules/shows/components/map-editor';
import { drawnSections, startingMap } from '@/modules/shows/helpers/venue-map';
import { fetchVenue, type VenueWithMap } from '@/modules/shows/services/shows-api';

export function VenuePage({ venueId }: { venueId: string }) {
  const { can } = useAccount();
  const { data: venue, error } = useLoaded(useCallback(() => orNull(fetchVenue(venueId)), [venueId]));
  if (venue === undefined) return <PageStatus error={error} />;
  const back = <ActionLink href="/dashboard/shows/venues">All venues</ActionLink>;
  if (venue === null) {
    return (
      <Page>
        <PageTitle>Nothing here</PageTitle>
        <p className="mb-4 text-lg">We could not find this venue.</p>
        {back}
      </Page>
    );
  }
  return (
    <Page>
      {back}
      {/* Smaller than other titles: the whole map belongs on the first screen */}
      <h1 className="display mt-1 text-[2.75rem] break-words lg:text-[4rem]">{venue.name}</h1>
      <p className="figures mt-2 mb-6 text-lg text-mute">{[venue.city, plural(venue.capacity, 'place')].filter(Boolean).join('. ')}</p>
      {can('catalog.write') ? <MapEditor key={venue.id} venue={venue} /> : <MapToSee venue={venue} />}
      <div className="mt-14">
        <Panel title="Sections">
          <Rows>
            {venue.sections.map(({ id, name, capacity, rows }) => (
              <Row key={id} title={name} detail={rows.length > 0 ? `${plural(rows.length, 'row')}, ${plural(capacity, 'seat')}` : `Standing or free seating, ${plural(capacity, 'place')}`} />
            ))}
          </Rows>
        </Panel>
      </div>
    </Page>
  );
}

function MapToSee({ venue }: { venue: VenueWithMap }) {
  if (!venue.sections.some(({ placement }) => placement)) return <p className="text-lg">This venue has no map yet.</p>;
  const sections = drawnSections(venue.sections);
  const drawing = startingMap(venue, sections);
  return <MapCanvas sections={sections} drawing={drawing} settled={drawing} editing={null} />;
}
