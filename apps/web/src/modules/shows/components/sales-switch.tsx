import { People, Rope } from '@/common/components/icons';
import { ConfirmButton } from '@/common/components/text-button';
import type { Show } from '@/common/services/sales';
import { salesClosed, salesReopened } from '@/modules/shows/helpers/says';
import { salesEndWords } from '@/modules/shows/helpers/times-words';
import { closeSales, reopenSales } from '@/modules/shows/services/shows-api';

/** Closes the sales of an event, at the door too, or opens them again. */
export function SalesSwitch({ show, onChanged }: { show: Show; onChanged(): Promise<unknown> }) {
  const { id, name, status } = show;
  switch (status) {
    case 'draft':
      return null;
    case 'on_sale':
      return (
        <ConfirmButton
          key={status}
          icon={<Rope />}
          title={`Close sales for ${name}?`}
          body="Nobody new can buy, online or at the door. Buyers who are paying right now can still finish, and tickets already sold stay valid. You can reopen sales later."
          keep="Keep selling"
          onConfirm={() => closeSales(id).then(onChanged)}
          says={salesClosed(name)}
        >
          Close sales
        </ConfirmButton>
      );
    case 'closed':
      return (
        <ConfirmButton key={status} icon={<People />} title={`Reopen sales for ${name}?`} body={`Tickets can be sold again at once, at the same prices. Online sales end ${salesEndWords(show, show.venue.timezone)}.`} keep="Not yet" onConfirm={() => reopenSales(id).then(onChanged)} says={salesReopened(name)}>
          Reopen sales
        </ConfirmButton>
      );
  }
}
