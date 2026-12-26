'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/common/components/button';
import { Ticket } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { isFocusLost } from '@/common/helpers/focus';
import { formatPrice, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { TurnTime } from '@/modules/event/components/turn-time';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import type { SelectionBarProps } from '@/modules/event/types/components';

const CARD =
  'rounded-xl bg-lifted p-4 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:pl-7';
const BUTTON = 'mt-4 w-full lg:mt-0 lg:w-auto';

export const SelectionBar = ({
  selection,
  signedOut,
  busy,
  onHold,
  room,
  now,
  onShowSeats,
}: SelectionBarProps) => {
  const { count } = selection;
  const holdButton = useRef<HTMLButtonElement>(null);
  const wasBusy = useRef(busy);
  useEffect(() => {
    // Nobody can press a busy button, and so it loses the keyboard. Whoever is asked something gets it back, and says yes with the same key
    if (wasBusy.current && !busy && isFocusLost()) {
      holdButton.current?.focus({ preventScroll: true });
    }
    wasBusy.current = busy;
  }, [busy]);

  const turn = room?.step.name === ROOM_STEP.INSIDE && (
    <TurnTime until={room.step.until} now={now} />
  );
  if (count === 0 && onShowSeats) {
    return (
      <div className={`${CARD} lg:flex lg:items-center lg:gap-8`}>
        {turn}
        <Button tone={BUTTON_TONE.PRIMARY} onClick={onShowSeats} className={BUTTON}>
          Choose your place
        </Button>
      </div>
    );
  }
  return (
    <div className={CARD}>
      {turn && <div className="mb-4">{turn}</div>}
      <div className="lg:flex lg:items-center lg:gap-8">
        <SelectionTotal selection={selection} />
        <Button
          ref={holdButton}
          tone={BUTTON_TONE.PRIMARY}
          busy={busy}
          disabled={count === 0}
          onClick={onHold}
          className={BUTTON}
        >
          <Ticket />
          {count === 0 ? 'Hold tickets' : `Hold ${plural(count, 'ticket')}`}
        </Button>
      </div>
      {signedOut && count > 0 && (
        <p className="mt-3 px-1 text-[0.9375rem] leading-snug text-mute lg:mt-2 lg:px-0">
          You sign in next. What you picked stays picked, but others can still take it.
        </p>
      )}
    </div>
  );
};

const SelectionTotal = ({
  selection: { count, lines, totalMinor, currency },
}: Pick<SelectionBarProps, 'selection'>) => (
  <div className="flex min-w-0 grow items-end justify-between gap-4 px-1 lg:px-0">
    <div className="min-w-0">
      <p className="font-bold">{count === 0 ? 'No seats chosen' : plural(count, 'ticket')}</p>
      <p className="truncate text-[0.9375rem] text-mute">
        {count === 0 ? 'Tap a free seat to choose it' : linesInWords(lines)}
      </p>
    </div>
    {count > 0 && (
      <p className="display figures shrink-0 text-[2rem]">{formatPrice(totalMinor, currency)}</p>
    )}
  </div>
);
