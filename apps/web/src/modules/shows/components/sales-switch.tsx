import { EVENT_STATUS } from '@kataar/shared';
import { People, Rope } from '@/common/components/icons';
import { ConfirmButton } from '@/common/components/text-button';
import type { Show } from '@/common/services/sales';
import { salesClosed, salesReopened } from '@/modules/shows/helpers/says';
import { salesEndWords } from '@/modules/shows/helpers/times-words';
import type { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import { closeSales, reopenSales } from '@/modules/shows/services/shows-api';

interface Props {
  show: Show;
  /** Finds out which dates of a series it is for. */
  change: ReturnType<typeof useWhichDates>['ask'];
  onChanged(): Promise<unknown>;
}

/** Closes the sales of an event, at the door too, or opens them again. */
export const SalesSwitch = ({ show, change, onChanged }: Props) => {
  const { id, name, status } = show;
  switch (status) {
    case EVENT_STATUS.DRAFT:
      return null;
    case EVENT_STATUS.ON_SALE:
      return (
        <ConfirmButton
          key={status}
          icon={<Rope />}
          title={`Close sales for ${name}?`}
          body="Nobody new can buy, online or at the door. Buyers who are paying right now can still finish, and tickets already sold stay valid. You can reopen sales later."
          keep="Keep selling"
          onConfirm={() => change((dates) => closeSales(id, dates)).then(onChanged)}
          says={salesClosed(name)}
        >
          Close sales
        </ConfirmButton>
      );
    case EVENT_STATUS.CLOSED:
      return (
        <ConfirmButton
          key={status}
          icon={<People />}
          title={`Reopen sales for ${name}?`}
          body={`Tickets can be sold again at once, at the same prices. Online sales end ${salesEndWords(show, show.venue.timezone)}.`}
          keep="Not yet"
          onConfirm={() => change((dates) => reopenSales(id, dates)).then(onChanged)}
          says={salesReopened(name)}
        >
          Reopen sales
        </ConfirmButton>
      );
  }
};
