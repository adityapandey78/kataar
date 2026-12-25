import type { RoomFigures } from '@kataar/shared';
import { Digits } from '@/common/components/digits';
import { HouseLine } from '@/common/components/house-line';
import { NothingYet, Panel } from '@/common/components/panel';
import { formatCount } from '@/common/helpers/format';

interface Props {
  figures: RoomFigures;
  /** Null once sales are open. */
  opensAt: string | null;
  now: number;
}

/** The people at the door. Before the opening it is how many have come, and after it how many still wait. */
export const RoomPanel = ({ figures, opensAt, now }: Props) => {
  const { joined, waiting, letIn, choosing } = figures;
  // By the clock, so that it turns at the opening and not with the next answer
  const open = opensAt === null || Date.parse(opensAt) <= now;
  if (joined === 0) {
    return (
      <Panel title="Waiting room">
        <NothingYet title="Nobody has joined yet">
          {!open && 'Buyers can join from now on, and all get a random place when sales open.'}
        </NothingYet>
      </Panel>
    );
  }
  return (
    <Panel title="Waiting room">
      <div className="border-t border-line pt-6">
        <p className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <span className="display text-[clamp(4rem,19vw,6.5rem)] !leading-[0.8]">
            <Digits>{formatCount(open ? waiting : joined)}</Digits>
          </span>
          <span className="text-xl font-bold">{open ? 'waiting' : 'in the draw'}</span>
        </p>
        {/* Tall while they wait, pink while they choose, short once they have been in */}
        <HouseLine
          show={{
            capacity: joined,
            sold: waiting,
            held: choosing,
            available: joined - waiting - choosing,
          }}
          most={90}
          className="mt-6 mb-4 block h-9"
        />
        {open ? (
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
