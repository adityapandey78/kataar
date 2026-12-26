'use client';
import { PERMISSION } from '@kataar/shared';
import { CapacityBar } from '@/common/components/capacity-bar';
import { CreateEvent } from '@/common/components/create-event';
import { Headline } from '@/common/components/headline';
import { BlankHeroPoster, HeroLayout } from '@/common/components/show-hero';
import { ActionLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';

const NOTHING_SOLD = { capacity: 120, sold: 0, held: 0, available: 120 };

export const FirstEvent = () => {
  const { can } = useAccount();
  const canCreate = can(PERMISSION.CATALOG_WRITE);
  return (
    <HeroLayout
      poster={<BlankHeroPoster />}
      capacity={
        <>
          <CapacityBar show={NOTHING_SOLD} maxStrokes={120} className="mb-4 block h-11 lg:h-16" />
          <p className="text-mute">These are places. They stand up as you sell them.</p>
        </>
      }
    >
      <div>
        <Headline max={13}>No events yet</Headline>
        <p className="mt-4 max-w-xl text-lg text-mute">
          {canCreate
            ? 'A name, a date, a venue and a price: then the first one can go on sale.'
            : 'They show up here once your team creates one.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        {canCreate && <CreateEvent />}
        {can(PERMISSION.TEAM_MANAGE) && <ActionLink href={ROUTE.TEAM}>Invite your team</ActionLink>}
      </div>
    </HeroLayout>
  );
};
