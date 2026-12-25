'use client';
import { PERMISSION } from '@kataar/shared';
import { Empty } from '@/common/components/empty';
import { Missing } from '@/common/components/missing';
import { Page } from '@/common/components/page';
import { Panel, Row, Rows } from '@/common/components/panel';
import { Strokes } from '@/common/components/strokes';
import { BackLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useAnswer } from '@/common/hooks/use-answer';
import { MAP_BOX, MapCanvas } from '@/modules/shows/components/map-canvas';
import { MapEditor } from '@/modules/shows/components/map-editor';
import { PlacePanel } from '@/modules/shows/components/place-panel';
import { drawnSections, startingMap } from '@/modules/shows/helpers/venue-map';
import { savePlace, venueQuestion } from '@/modules/shows/services/shows-api';
import type { VenueWithMap } from '@/modules/shows/types/services';

const NAME = 'display mt-1 text-[2.75rem] break-words lg:text-[4rem]';
const PLACES = 'figures mt-2 mb-6 text-lg text-mute';

export const VenuePage = ({ venueId }: { venueId: string }) => {
  const { can } = useAccount();
  const { data: venue, error, reload } = useAnswer(venueQuestion(venueId), { fresh: true });
  const back = <BackLink href={ROUTE.VENUES}>All venues</BackLink>;
  if (venue === undefined) {
    return (
      <Page>
        {back}
        <div className={error ? 'mt-4' : ''}>
          <Waiting what="this venue" error={error} onRetry={reload} lead>
            <p className={NAME}>
              <Strokes w="6em" />
            </p>
            <p className={PLACES}>
              <Strokes w="18ch" />
            </p>
            <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className={`${MAP_BOX} flex items-end p-6 text-[3rem]`}>
                <Strokes />
              </div>
            </div>
          </Waiting>
        </div>
      </Page>
    );
  }
  if (venue === null) {
    return (
      <Page>
        <Missing what="venue" href={ROUTE.VENUES}>
          All venues
        </Missing>
      </Page>
    );
  }
  return (
    <Page>
      {back}
      {/* Smaller than other titles: the whole map belongs on the first screen */}
      <h1 className={NAME}>{venue.name}</h1>
      <p className={PLACES}>
        {[venue.city, plural(venue.capacity, 'place')].filter(Boolean).join('. ')}
      </p>
      {can(PERMISSION.CATALOG_WRITE) ? (
        <MapEditor key={venue.id} venue={venue} />
      ) : (
        <MapToSee venue={venue} />
      )}
      <div className="mt-14 grid gap-12">
        <PlacePanel
          venue={venue}
          mayChange={can(PERMISSION.CATALOG_WRITE)}
          onSave={(form) => savePlace(venue.id, form).then(reload)}
        />
        <Panel title="Sections">
          <Rows>
            {venue.sections.map(({ id, name, capacity, rows }) => (
              <Row
                key={id}
                title={name}
                detail={
                  rows.length > 0
                    ? `${plural(rows.length, 'row')}, ${plural(capacity, 'seat')}`
                    : `Standing or free seating, ${plural(capacity, 'place')}`
                }
              />
            ))}
          </Rows>
        </Panel>
      </div>
    </Page>
  );
};

const MapToSee = ({ venue }: { venue: VenueWithMap }) => {
  if (!venue.sections.some(({ placement }) => placement)) {
    return (
      <Empty title="No map yet">Buyers choose from a list of sections until there is one.</Empty>
    );
  }
  const sections = drawnSections(venue.sections);
  const drawing = startingMap(venue, sections);
  return <MapCanvas sections={sections} drawing={drawing} settled={drawing} editing={null} />;
};
