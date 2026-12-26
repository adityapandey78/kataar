'use client';
import { PERMISSION } from '@kataar/shared';
import { ButtonLink } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { Row, Rows, BlankRows } from '@/common/components/panel';
import { ActionLink, BackLink } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { EMPTY_REASON } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { venuesQuery } from '@/modules/shows/services/venues-api';

export const VenuesPage = () => {
  const { can } = useAccount();
  const { data: venues, error, reload } = useApiQuery(venuesQuery);
  const mayChange = can(PERMISSION.CATALOG_WRITE);
  return (
    <Page>
      <BackLink href={ROUTE.EVENTS}>All events</BackLink>
      <PageTitle>Venues</PageTitle>
      {mayChange && (
        <ButtonLink href={ROUTE.NEW_VENUE} className="mb-8">
          Add a venue
        </ButtonLink>
      )}
      {(!venues || error) && (
        <LoadingOrError what="your venues" error={error} onRetry={reload} isMain>
          <BlankRows rows={4} />
        </LoadingOrError>
      )}
      {venues && (
        <>
          {venues.length === 0 && !error && (
            <div className="border-t border-line pt-10">
              <Empty title="No venues yet" reason={EMPTY_REASON.NOTHING_YET}>
                {mayChange
                  ? 'Add a place once, with its sections and seats, and use it for every event there.'
                  : 'They show up here once your team adds one.'}
              </Empty>
            </div>
          )}
          <Rows>
            {venues.map(({ id, name, city, capacity, hasMap }) => {
              const needsMap = mayChange && !hasMap;
              return (
                <Row
                  key={id}
                  title={name}
                  detail={[city, plural(capacity, 'place'), hasMap ? 'With a map' : 'No map yet']
                    .filter(Boolean)
                    .join('. ')}
                  action={
                    <ActionLink
                      href={`${ROUTE.VENUES}/${id}`}
                      aria-label={`${needsMap ? 'Draw the map of' : 'Open'} ${name}`}
                    >
                      {needsMap ? 'Draw the map' : 'Open'}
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
};
