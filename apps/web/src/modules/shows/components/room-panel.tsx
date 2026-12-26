import { CapacityBar } from '@/common/components/capacity-bar';
import { Digits } from '@/common/components/digits';
import { NothingYet, Panel } from '@/common/components/panel';
import { formatCount } from '@/common/helpers/format';
import type { RoomPanelProps } from '@/modules/shows/types/components';

export const RoomPanel = ({ figures, opensAt, now }: RoomPanelProps) => {
  const { joined, waiting, letIn, choosing } = figures;
  // By the clock, so that it turns at the opening and not with the next answer
  const isOpen = opensAt === null || Date.parse(opensAt) <= now;
  if (joined === 0) {
    return (
      <Panel title="Waiting room">
        <NothingYet title="Nobody has joined yet">
          {!isOpen && 'Buyers can join from now on, and all get a random place when sales open.'}
        </NothingYet>
      </Panel>
    );
  }
  return (
    <Panel title="Waiting room">
      <div className="border-t border-line pt-6">
        <p className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <span className="display text-[clamp(4rem,19vw,6.5rem)] !leading-[0.8]">
            <Digits>{formatCount(isOpen ? waiting : joined)}</Digits>
          </span>
          <span className="text-xl font-bold">{isOpen ? 'waiting' : 'in the draw'}</span>
        </p>
        <CapacityBar
          show={{
            capacity: joined,
            sold: waiting,
            held: choosing,
            available: joined - waiting - choosing,
          }}
          maxStrokes={90}
          className="mt-6 mb-4 block h-9"
        />
        {isOpen ? (
          <>
            <ul className="figures flex flex-wrap gap-x-7 gap-y-1 font-semibold">
              <li className={choosing > 0 ? 'text-rani' : ''}>
                {formatCount(choosing)} choosing now
              </li>
              <li>{formatCount(letIn)} let in</li>
              <li>{formatCount(joined)} joined in all</li>
            </ul>
            <p className="mt-3 max-w-xl text-mute">
              People are let in as fast as places can be held, and never more than there are places
              left.
            </p>
          </>
        ) : (
          <p className="max-w-xl text-mute">
            They all get a random place when sales open. Whoever joins later stands behind them.
          </p>
        )}
      </div>
    </Panel>
  );
};
