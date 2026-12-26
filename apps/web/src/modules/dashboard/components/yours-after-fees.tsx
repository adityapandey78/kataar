import { Amount } from '@/common/components/amount';
import { BlankText } from '@/common/components/blank-text';
import { NothingYet, Panel } from '@/common/components/panel';
import { ActionLink } from '@/common/components/text-button';
import { Loading } from '@/common/components/waiting';
import { ROUTE } from '@/common/constants/routes';
import { plural } from '@/common/helpers/format';
import type { Money } from '@/common/types/services';

export const YoursAfterFees = ({ money }: { money: Money | null | undefined }) => (
  <Panel title="Yours after fees">
    {money ? (
      <Totals money={money} />
    ) : (
      <Loading what="your money">
        <p className="display mt-4 text-[3.75rem]">
          <BlankText width="3em" />
        </p>
        <p className="mt-2.5 mb-2">
          <BlankText width="12ch" />
        </p>
      </Loading>
    )}
  </Panel>
);

const Totals = ({ money: { totals, shows } }: { money: Money }) => {
  if (totals.length === 0) {
    return (
      <NothingYet title="No money yet">It adds up here from the first paid ticket.</NothingYet>
    );
  }
  return (
    <>
      {totals.map(({ currency, yoursMinor }) => (
        <div key={currency} className="mt-4 mb-2">
          <Amount minor={yoursMinor} currency={currency} max={3.75} />
          <p className="mt-2.5 text-mute">
            From {plural(shows.filter((show) => show.currency === currency).length, 'event')}
          </p>
        </div>
      ))}
      <ActionLink href={ROUTE.MONEY}>See how it adds up</ActionLink>
    </>
  );
};
