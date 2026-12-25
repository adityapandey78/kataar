import { SECTION_KIND } from '@kataar/shared';
import { HouseLine } from '@/common/components/house-line';
import { formatCount, formatPrice } from '@/common/helpers/format';
import type { SectionSales } from '@/common/types/services';
import { byPrice } from '@/modules/shows/helpers/sections';
import type { PriceGroup } from '@/modules/shows/types/helpers';

/** Past this many sections, a list says less than its sums do. */
const LONG = 12;

/** Where in the house it is selling: one line per section, under the price they share. */
export const SectionLines = ({ sections }: { sections: SectionSales[] }) => {
  const folded = sections.length > LONG;
  return (
    <div className="border-t border-line">
      {byPrice(sections).map((group) => (
        <div key={`${group.priceMinor}:${group.ticketType}`} className="border-b border-line py-4">
          {folded ? <Folded group={group} /> : <Open group={group} />}
        </div>
      ))}
    </div>
  );
};

const Open = ({ group }: { group: PriceGroup }) => {
  return (
    <>
      <PriceName group={group} />
      <Sections sections={group.sections} />
    </>
  );
};

const Folded = ({ group }: { group: PriceGroup }) => {
  return (
    <details className="fold">
      <summary className="row-link">
        <PriceName group={group} />
        <span className="mt-3 block">
          <Line name={`${formatCount(group.sections.length)} sections`} places={group} />
        </span>
        <span className="mt-2 inline-flex min-h-11 items-center font-bold underline underline-offset-3">
          <span className="fold-mark" />
          &nbsp;sections
        </span>
      </summary>
      <Sections sections={group.sections} />
    </details>
  );
};

const PriceName = ({ group: { ticketType, priceMinor, currency } }: { group: PriceGroup }) => (
  <span className="flex items-baseline justify-between gap-4 text-[1.0625rem] font-bold">
    <span>{ticketType}</span>
    <span className="figures">{formatPrice(priceMinor, currency)}</span>
  </span>
);

const Sections = ({ sections }: { sections: SectionSales[] }) => (
  <ul className="mt-3 grid gap-4">
    {sections.map((section) => (
      <li key={section.id}>
        <Line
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

const Line = ({
  name,
  places,
}: {
  name: string;
  places: Pick<SectionSales, 'capacity' | 'sold' | 'held' | 'available'>;
}) => {
  return (
    <span className="grid items-center gap-x-6 gap-y-2 md:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,17rem)]">
      <span className="font-semibold">{name}</span>
      <HouseLine show={places} most={60} className="block h-5 max-md:order-last" />
      <span className="figures text-mute">
        {formatCount(places.sold)} of {formatCount(places.capacity)} sold
        {places.held > 0 && (
          <span className="text-rani">, {formatCount(places.held)} being paid for</span>
        )}
        , {formatCount(places.available)} free
      </span>
    </span>
  );
};
