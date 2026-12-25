import { randomFrom } from '@/common/helpers/poster-seed';
import { HOLD_SECONDS, HOUSE, MOST_SEATS } from '@/modules/landing/constants/example-house';
import {
  EXAMPLE_SALE_ACTION,
  EXAMPLE_SALE_NEWS,
  EXAMPLE_SALE_STAGE,
  EXAMPLE_SEAT,
  type ExampleSaleNews,
  type ExampleSaleStage,
  type ExampleSeat,
} from '@/modules/landing/constants/sale';

// The example sale on the landing page: what a buyer sees when a popular show opens, with other buyers made up.

export type Seat = ExampleSeat;
export interface Sale {
  seats: Seat[];
  stage: ExampleSaleStage;
  secondsLeft: number;
  /** Seats that just went back on sale because the time ran out. */
  returned: number[];
  /** What just happened, when it needs saying. */
  news: ExampleSaleNews | null;
}
export type SaleAction =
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

export const openSale = (): Sale => {
  const random = randomFrom('opening night');
  return {
    seats: Array.from({ length: HOUSE.seatCount }, () =>
      random() < 0.3 ? EXAMPLE_SEAT.TAKEN : EXAMPLE_SEAT.FREE,
    ),
    stage: EXAMPLE_SALE_STAGE.CHOOSING,
    secondsLeft: HOLD_SECONDS,
    returned: [],
    news: null,
  };
};

export const seatsThat = ({ seats }: Sale, state: Seat) =>
  seats.flatMap((seat, i) => (seat === state ? [i] : []));

const give = (sale: Sale, from: Seat, to: Seat) =>
  sale.seats.map((seat) => (seat === from ? to : seat));

export const sell = (sale: Sale, action: SaleAction): Sale => {
  switch (action.type) {
    case EXAMPLE_SALE_ACTION.TOGGLE_SEAT: {
      const { seats, stage } = sale;
      const mine = seats[action.seat] === EXAMPLE_SEAT.YOURS;
      if (stage !== EXAMPLE_SALE_STAGE.CHOOSING || seats[action.seat] === EXAMPLE_SEAT.TAKEN) {
        return sale;
      }
      if (!mine && seatsThat(sale, EXAMPLE_SEAT.YOURS).length === MOST_SEATS) {
        return sale;
      }
      return {
        ...sale,
        seats: seats.with(action.seat, mine ? EXAMPLE_SEAT.FREE : EXAMPLE_SEAT.YOURS),
        news: null,
      };
    }
    case EXAMPLE_SALE_ACTION.HOLD:
      return seatsThat(sale, EXAMPLE_SEAT.YOURS).length > 0 &&
        sale.stage === EXAMPLE_SALE_STAGE.CHOOSING
        ? { ...sale, stage: EXAMPLE_SALE_STAGE.HELD, secondsLeft: HOLD_SECONDS, news: null }
        : sale;
    case EXAMPLE_SALE_ACTION.PAY:
      return sale.stage === EXAMPLE_SALE_STAGE.HELD
        ? { ...sale, stage: EXAMPLE_SALE_STAGE.PAID }
        : sale;
    case EXAMPLE_SALE_ACTION.RELEASE:
      return sale.stage === EXAMPLE_SALE_STAGE.HELD
        ? {
            ...sale,
            stage: EXAMPLE_SALE_STAGE.CHOOSING,
            seats: give(sale, EXAMPLE_SEAT.YOURS, EXAMPLE_SEAT.FREE),
          }
        : sale;
    case EXAMPLE_SALE_ACTION.SECOND_PASSED: {
      if (sale.stage !== EXAMPLE_SALE_STAGE.HELD) {
        return sale;
      }
      if (sale.secondsLeft > 1) {
        return { ...sale, secondsLeft: sale.secondsLeft - 1 };
      }
      return {
        ...sale,
        stage: EXAMPLE_SALE_STAGE.CHOOSING,
        seats: give(sale, EXAMPLE_SEAT.YOURS, EXAMPLE_SEAT.FREE),
        returned: seatsThat(sale, EXAMPLE_SEAT.YOURS),
        news: EXAMPLE_SALE_NEWS.TIME_RAN_OUT,
      };
    }
    case EXAMPLE_SALE_ACTION.RIVAL_BUYS: {
      // The next buyer takes what just came back. A seat that is only picked, not held, can still be lost.
      const free = seatsThat(sale, EXAMPLE_SEAT.FREE);
      const picked =
        sale.stage === EXAMPLE_SALE_STAGE.CHOOSING ? seatsThat(sale, EXAMPLE_SEAT.YOURS) : [];
      const back = sale.returned.filter((seat) => sale.seats[seat] === EXAMPLE_SEAT.FREE);
      const wanted = back.length > 0 ? back : [...free, ...picked];
      const seat = wanted[Math.floor(action.random * wanted.length)];
      if (seat === undefined) {
        return sale;
      }
      return {
        ...sale,
        seats: sale.seats.with(seat, EXAMPLE_SEAT.TAKEN),
        returned: back.filter((other) => other !== seat),
        news: picked.includes(seat) ? EXAMPLE_SALE_NEWS.SOMEBODY_WAS_FASTER : sale.news,
      };
    }
    case EXAMPLE_SALE_ACTION.START_AGAIN:
      return openSale();
  }
};
