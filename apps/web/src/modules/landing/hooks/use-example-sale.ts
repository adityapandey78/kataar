import { useReducer } from 'react';
import { useInterval } from '@/common/hooks/use-interval';
import {
  EXAMPLE_SALE_ACTION,
  EXAMPLE_SALE_STAGE,
  EXAMPLE_SEAT,
} from '@/modules/landing/constants/sale';
import { findSeats, openSale, updateSale } from '@/modules/landing/helpers/sale';

const RIVAL_BUYS_EVERY_MS = 850;

export const useExampleSale = (isVisible: boolean) => {
  const [sale, dispatch] = useReducer(updateSale, undefined, openSale);
  const yourSeats = findSeats(sale, EXAMPLE_SEAT.YOURS);
  const freeCount = findSeats(sale, EXAMPLE_SEAT.FREE).length;

  useInterval(RIVAL_BUYS_EVERY_MS, isVisible && freeCount > 0, () =>
    dispatch({ type: EXAMPLE_SALE_ACTION.RIVAL_BUYS, random: Math.random() }),
  );
  useInterval(1_000, isVisible && sale.stage === EXAMPLE_SALE_STAGE.HELD, () =>
    dispatch({ type: EXAMPLE_SALE_ACTION.SECOND_PASSED }),
  );

  return { sale, yourSeats, freeCount, dispatch };
};
