'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PERMISSION } from '@kataar/shared';
import { ConfirmDialog } from '@/common/components/dialog';
import { NoAccess } from '@/common/components/no-access';
import { Page } from '@/common/components/page';
import { PageTitle } from '@/common/components/page-title';
import { BackLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { NewVenue } from '@/modules/shows/components/new-venue';
import { isEmpty, only } from '@/modules/shows/helpers/event-form';
import { venueSaved } from '@/modules/shows/helpers/says';
import { EMPTY_VENUE, toVenueBody, venueErrors } from '@/modules/shows/helpers/venue-form';
import { useLeaveGuard } from '@/modules/shows/hooks/use-leave-guard';
import { createVenue, venuesQuestion } from '@/modules/shows/services/shows-api';

export const NewVenuePage = () => {
  return useAccount().can(PERMISSION.CATALOG_WRITE) ? <Create /> : <NoAccess cannot="add venues" />;
};

const Create = () => {
  const router = useRouter();
  const body = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState(EMPTY_VENUE);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();
  const { data: others, reload } = useAnswer(venuesQuestion);
  const guard = useLeaveGuard(JSON.stringify(form) !== JSON.stringify(EMPTY_VENUE));

  const save = async () => {
    if (!isEmpty(venueErrors(form))) {
      flushSync(() => setTried(true));
      return body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
    await run(() => createVenue(toVenueBody(form)).finally(reload), venueSaved(form.name.trim()), {
      leave: ({ id }) => {
        guard.release();
        router.replace(`${ROUTE.VENUES}/${id}`);
      },
    });
  };

  return (
    <Page>
      <BackLink href={ROUTE.VENUES}>All venues</BackLink>
      <PageTitle>New venue</PageTitle>
      <div ref={body} className="max-w-[42rem]">
        <NewVenue
          form={form}
          errors={only(venueErrors(form), (field) => tried || left.has(field))}
          ownCities={(others ?? []).map(({ city }) => city)}
          busy={busy}
          error={error}
          onChange={setForm}
          leaveField={(field) => setLeft((fields) => new Set(fields).add(field))}
          onSave={() => void save()}
          onCancel={null}
        />
      </div>
      <ConfirmDialog
        open={guard.asking}
        danger
        title="Leave without saving?"
        body="What you typed for this venue will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={guard.leave}
        onCancel={guard.stay}
      />
    </Page>
  );
};
