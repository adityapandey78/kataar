import type {
  EXAMPLE_SALE_ACTION,
  ExampleSaleNews,
  ExampleSaleStage,
  ExampleSeat,
} from '@/modules/landing/constants/sale';

export interface ExampleSale {
  seats: ExampleSeat[];
  stage: ExampleSaleStage;
  secondsLeft: number;
  returnedSeats: number[];
  news: ExampleSaleNews | null;
}

export type ExampleSaleAction =
  | { type: typeof EXAMPLE_SALE_ACTION.TOGGLE_SEAT; seat: number }
  | {
      type:
        | typeof EXAMPLE_SALE_ACTION.HOLD
        | typeof EXAMPLE_SALE_ACTION.PAY
        | typeof EXAMPLE_SALE_ACTION.RELEASE
        | typeof EXAMPLE_SALE_ACTION.SECOND_PASSED
        | typeof EXAMPLE_SALE_ACTION.START_AGAIN;
    }
  | { type: typeof EXAMPLE_SALE_ACTION.RIVAL_BUYS; random: number };
