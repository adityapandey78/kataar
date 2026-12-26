import { EVENT_STATUS } from '@kataar/shared';
import { People, Rope } from '@/common/components/icons';
import { ConfirmButton } from '@/common/components/text-button';
import { salesClosed, salesReopened } from '@/modules/shows/helpers/show-messages';
import { salesEndText } from '@/modules/shows/helpers/times-text';
import { closeSales, reopenSales } from '@/modules/shows/services/shows-api';
import type { SalesSwitchProps } from '@/modules/shows/types/components';

/** Closing stops sales at the door too. */
export const SalesSwitch = ({ show, change, onChanged }: SalesSwitchProps) => {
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
          cancelLabel="Keep selling"
          onConfirm={() => change((scope) => closeSales(id, scope)).then(onChanged)}
          messages={salesClosed(name)}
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
          body={`Tickets can be sold again at once, at the same prices. Online sales end ${salesEndText(show, show.venue.timezone)}.`}
          cancelLabel="Not yet"
          onConfirm={() => change((scope) => reopenSales(id, scope)).then(onChanged)}
          messages={salesReopened(name)}
        >
          Reopen sales
        </ConfirmButton>
      );
  }
};
