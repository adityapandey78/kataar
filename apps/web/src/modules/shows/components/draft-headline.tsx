import { useRouter } from 'next/navigation';
import { DATE_SCOPE, PERMISSION } from '@kataar/shared';
import { Edit, People, Trash } from '@/common/components/icons';
import { ActionLink, ConfirmButton } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { formatCount, formatDateTime, formatDayTime } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import type { Sales } from '@/common/types/services';
import { recreateEventRequest } from '@/modules/shows/helpers/event-body';
import { putOnSaleQuestion } from '@/modules/shows/helpers/put-on-sale-text';
import { draftDeleted, eventPutOnSale } from '@/modules/shows/helpers/show-messages';
import { createShow, deleteShow, publishShow } from '@/modules/shows/services/shows-api';
import type { DraftHeadlineProps } from '@/modules/shows/types/components';

export const DraftHeadline = (props: DraftHeadlineProps) => {
  const { show } = props.sales;
  const { can } = useAccount();
  return (
    <section aria-label="Before it goes on sale">
      <p className="display text-[clamp(3rem,14vw,6.5rem)]">{formatCount(show.capacity)} places</p>
      <p className="mt-3 mb-6 text-xl font-bold">Not on sale yet</p>
      {can(PERMISSION.CATALOG_WRITE) && (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          <PutOnSale {...props} />
          <ActionLink href={`${ROUTE.EVENTS}/${show.id}/edit`} aria-label={`Change ${show.name}`}>
            <Edit />
            Change
          </ActionLink>
          <DeleteDraft show={show} />
        </div>
      )}
    </section>
  );
};

const PutOnSale = ({ sales: { show, now }, draftCount, onPublished }: DraftHeadlineProps) => {
  const { salesOpenAt } = show;
  const { timezone } = show.venue;
  const opensAt = salesOpenAt && Date.parse(now) < Date.parse(salesOpenAt) ? salesOpenAt : null;
  const scope = draftCount > 1 ? DATE_SCOPE.ALL_COMING : undefined;
  return (
    <ConfirmButton
      raised
      icon={<People />}
      {...putOnSaleQuestion(
        show.name,
        opensAt && formatDateTime(opensAt, timezone),
        show.explore.state,
        draftCount,
      )}
      cancelLabel="Not yet"
      onConfirm={() => publishShow(show.id, undefined, scope).then(onPublished)}
      messages={eventPutOnSale(show.name, opensAt && formatDayTime(opensAt, timezone))}
    >
      {draftCount > 1 ? `Put ${formatCount(draftCount)} dates on sale` : 'Put on sale'}
    </ConfirmButton>
  );
};

const DeleteDraft = ({ show: { id, name, seriesId } }: { show: Sales['show'] }) => {
  const router = useRouter();
  return (
    <ConfirmButton
      icon={<Trash />}
      label={`Delete ${name}`}
      title={`Delete ${name}?`}
      body={
        seriesId === null
          ? 'Buyers have never seen it. Its words and prices go with it, and so do greetings of its performers, which Undo does not bring back.'
          : 'Only this date goes. Buyers have never seen it, and the other dates stay as they are. This cannot be undone.'
      }
      cancelLabel="Keep it"
      danger
      onConfirm={() => deleteShow(id)}
      navigate={() => router.replace('/dashboard/shows?when=draft')}
      messages={draftDeleted(name, (deleted) => createShow(recreateEventRequest(deleted)))}
    >
      Delete
    </ConfirmButton>
  );
};
