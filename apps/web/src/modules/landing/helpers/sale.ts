import { randomFrom } from '@/common/helpers/poster-seed';
import { HOLD_SECONDS, HOUSE, MAX_SEATS } from '@/modules/landing/constants/example-house';
import {
  EXAMPLE_SALE_ACTION,
  EXAMPLE_SALE_NEWS,
  EXAMPLE_SALE_STAGE,
  EXAMPLE_SEAT,
  type ExampleSeat,
} from '@/modules/landing/constants/sale';
import type { ExampleSale, ExampleSaleAction } from '@/modules/landing/types/helpers';

const SHARE_TAKEN_AT_OPENING = 0.3;

export const openSale = (): ExampleSale => {
  const random = randomFrom('opening night');
  return {
    seats: Array.from({ length: HOUSE.seatCount }, () =>
      random() < SHARE_TAKEN_AT_OPENING ? EXAMPLE_SEAT.TAKEN : EXAMPLE_SEAT.FREE,
    ),
    stage: EXAMPLE_SALE_STAGE.CHOOSING,
    secondsLeft: HOLD_SECONDS,
    returnedSeats: [],
    news: null,
  };
};

export const findSeats = ({ seats }: ExampleSale, state: ExampleSeat): number[] =>
  seats.flatMap((seat, index) => (seat === state ? [index] : []));

export const updateSale = (sale: ExampleSale, action: ExampleSaleAction): ExampleSale => {
  switch (action.type) {
    case EXAMPLE_SALE_ACTION.TOGGLE_SEAT:
      return toggleSeat(sale, action.seat);
    case EXAMPLE_SALE_ACTION.HOLD:
      return holdPickedSeats(sale);
    case EXAMPLE_SALE_ACTION.PAY:
      return sale.stage === EXAMPLE_SALE_STAGE.HELD
        ? { ...sale, stage: EXAMPLE_SALE_STAGE.PAID }
        : sale;
    case EXAMPLE_SALE_ACTION.RELEASE:
      return sale.stage === EXAMPLE_SALE_STAGE.HELD ? putSeatsBack(sale) : sale;
    case EXAMPLE_SALE_ACTION.SECOND_PASSED:
      return countDown(sale);
    case EXAMPLE_SALE_ACTION.RIVAL_BUYS:
      return sellToRival(sale, action.random);
    case EXAMPLE_SALE_ACTION.START_AGAIN:
      return openSale();
  }
};

const toggleSeat = (sale: ExampleSale, index: number): ExampleSale => {
  const seat = sale.seats[index];
  if (sale.stage !== EXAMPLE_SALE_STAGE.CHOOSING || seat === EXAMPLE_SEAT.TAKEN) {
    return sale;
  }
  const isPicked = seat === EXAMPLE_SEAT.YOURS;
  if (!isPicked && findSeats(sale, EXAMPLE_SEAT.YOURS).length === MAX_SEATS) {
    return sale;
  }
  return {
    ...sale,
    seats: sale.seats.with(index, isPicked ? EXAMPLE_SEAT.FREE : EXAMPLE_SEAT.YOURS),
    news: null,
  };
};

const holdPickedSeats = (sale: ExampleSale): ExampleSale => {
  const hasPicked = findSeats(sale, EXAMPLE_SEAT.YOURS).length > 0;
  if (!hasPicked || sale.stage !== EXAMPLE_SALE_STAGE.CHOOSING) {
    return sale;
  }
  return { ...sale, stage: EXAMPLE_SALE_STAGE.HELD, secondsLeft: HOLD_SECONDS, news: null };
};

const putSeatsBack = (sale: ExampleSale): ExampleSale => ({
  ...sale,
  stage: EXAMPLE_SALE_STAGE.CHOOSING,
  seats: sale.seats.map((seat) => (seat === EXAMPLE_SEAT.YOURS ? EXAMPLE_SEAT.FREE : seat)),
});

const countDown = (sale: ExampleSale): ExampleSale => {
  if (sale.stage !== EXAMPLE_SALE_STAGE.HELD) {
    return sale;
  }
  if (sale.secondsLeft > 1) {
    return { ...sale, secondsLeft: sale.secondsLeft - 1 };
  }
  return {
    ...putSeatsBack(sale),
    returnedSeats: findSeats(sale, EXAMPLE_SEAT.YOURS),
    news: EXAMPLE_SALE_NEWS.TIME_RAN_OUT,
  };
};

const sellToRival = (sale: ExampleSale, random: number): ExampleSale => {
  const freeSeats = findSeats(sale, EXAMPLE_SEAT.FREE);
  const pickedSeats =
    sale.stage === EXAMPLE_SALE_STAGE.CHOOSING ? findSeats(sale, EXAMPLE_SEAT.YOURS) : [];
  const returnedSeats = sale.returnedSeats.filter((seat) => freeSeats.includes(seat));
  const wantedSeats = returnedSeats.length > 0 ? returnedSeats : [...freeSeats, ...pickedSeats];
  const boughtSeat = wantedSeats[Math.floor(random * wantedSeats.length)];
  if (boughtSeat === undefined) {
    return sale;
  }
  return {
    ...sale,
    seats: sale.seats.with(boughtSeat, EXAMPLE_SEAT.TAKEN),
    returnedSeats: returnedSeats.filter((seat) => seat !== boughtSeat),
    news: pickedSeats.includes(boughtSeat) ? EXAMPLE_SALE_NEWS.SOMEBODY_WAS_FASTER : sale.news,
  };
};
