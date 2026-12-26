import { SECTION_KIND } from '@kataar/shared';
import { CapacityBar } from '@/common/components/capacity-bar';
import { formatCount, formatPrice } from '@/common/helpers/format';
import type { SectionSales } from '@/common/types/services';
import { groupSectionsByPrice } from '@/modules/shows/helpers/price-groups';
import type { PriceGroup } from '@/modules/shows/types/helpers';

/** Past this many sections, a list says less than its sums do. */
const MAX_OPEN_SECTIONS = 12;

export const SectionLines = ({ sections }: { sections: SectionSales[] }) => {
  const isFolded = sections.length > MAX_OPEN_SECTIONS;
  return (
    <div className="border-t border-line">
      {groupSectionsByPrice(sections).map((group) => (
        <div key={`${group.priceMinor}:${group.ticketType}`} className="border-b border-line py-4">
          {isFolded ? <FoldedGroup group={group} /> : <OpenGroup group={group} />}
        </div>
      ))}
    </div>
  );
};

const OpenGroup = ({ group }: { group: PriceGroup }) => (
  <>
    <TicketPrice group={group} />
    <SectionList sections={group.sections} />
  </>
);

const FoldedGroup = ({ group }: { group: PriceGroup }) => (
  <details className="fold">
    <summary className="row-link">
      <TicketPrice group={group} />
      <span className="mt-3 block">
        <SalesLine name={`${formatCount(group.sections.length)} sections`} places={group} />
      </span>
      <span className="mt-2 inline-flex min-h-11 items-center font-bold underline underline-offset-3">
        <span className="fold-mark" />
        &nbsp;sections
      </span>
    </summary>
    <SectionList sections={group.sections} />
  </details>
);

const TicketPrice = ({ group: { ticketType, priceMinor, currency } }: { group: PriceGroup }) => (
  <span className="flex items-baseline justify-between gap-4 text-[1.0625rem] font-bold">
    <span>{ticketType}</span>
    <span className="figures">{formatPrice(priceMinor, currency)}</span>
  </span>
);

const SectionList = ({ sections }: { sections: SectionSales[] }) => (
  <ul className="mt-3 grid gap-4">
    {sections.map((section) => (
      <li key={section.id}>
        <SalesLine
          name={
            section.kind === SECTION_KIND.GENERAL_ADMISSION
              ? `${section.name}, no fixed seats`
              : section.name
          }
          places={section}
        />
      </li>
    ))}
  </ul>
);

const SalesLine = ({
  name,
  places,
}: {
  name: string;
  places: Pick<SectionSales, 'capacity' | 'sold' | 'held' | 'available'>;
}) => (
  <span className="grid items-center gap-x-6 gap-y-2 md:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,17rem)]">
    <span className="font-semibold">{name}</span>
    <CapacityBar show={places} maxStrokes={60} className="block h-5 max-md:order-last" />
    <span className="figures text-mute">
      {formatCount(places.sold)} of {formatCount(places.capacity)} sold
      {places.held > 0 && (
        <span className="text-rani">, {formatCount(places.held)} being paid for</span>
      )}
      , {formatCount(places.available)} free
    </span>
  </span>
);
