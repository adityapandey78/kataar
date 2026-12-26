'use client';
import { useState } from 'react';
import { HOLD_ERROR } from '@kataar/shared';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { MOOD } from '@/common/constants/moods';
import { useAction } from '@/common/hooks/use-action';
import { codeOf } from '@/common/services/api';
import { mayBeSold, releaseMessages, soldMessages } from '@/modules/event/helpers/box-office';
import { releaseDoorHold, sellAtDoor } from '@/modules/event/services/box-office-api';
import type { PaymentProps } from '@/modules/event/types/pages';
import type { Sale } from '@/modules/event/types/services';

const NOT_HELD: ReadonlySet<string | null> = new Set([HOLD_ERROR.EXPIRED, HOLD_ERROR.NOT_ACTIVE]);

export const useDoorSale = ({
  held,
  onSold,
  onReleased,
  onExpired,
}: Pick<PaymentProps, 'held' | 'onSold' | 'onReleased' | 'onExpired'>) => {
  /** What was sent and may be sold, though no answer came. From then on nothing can be changed or let go: only the API knows, so the button asks it. */
  const [unconfirmedSale, setUnconfirmedSale] = useState<Sale | null>(null);
  const { busy, pressed, error, run } = useAction();

  /** An unconfirmed sale is sent again as it was, whatever stands in the form. */
  const sell = async (formSale: Sale) => {
    const sale = unconfirmedSale ?? formSale;
    await run(
      async () => {
        try {
          return await sellAtDoor(held.id, sale);
        } catch (failure) {
          if (NOT_HELD.has(codeOf(failure))) {
            onExpired({
              title: 'Not sold',
              text: 'Time ran out, and the tickets went back on sale. Hold them again. If you have the money already, do not take it twice.',
              icon: MOOD.PITY,
            });
          }
          setUnconfirmedSale(mayBeSold(failure, unconfirmedSale !== null) ? sale : null);
          throw failure;
        }
      },
      soldMessages(held, sale.buyerEmail),
      { navigate: onSold },
    );
  };

  const release = () =>
    void run(() => releaseDoorHold(held.id), releaseMessages(held.lines.length), {
      buttonName: BUTTON_NAME.LET_GO,
      navigate: onReleased,
    });

  const isReleasing = busy && pressed === BUTTON_NAME.LET_GO;
  return { isUnconfirmed: unconfirmedSale !== null, busy, isReleasing, error, sell, release };
};
