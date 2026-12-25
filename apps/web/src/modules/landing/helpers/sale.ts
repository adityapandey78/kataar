import { randomFrom } from '@/common/helpers/poster-seed';
import { HOLD_SECONDS, HOUSE, MOST_SEATS } from '@/modules/landing/constants';

// The example sale on the landing page: what a buyer sees when a popular show opens, with other buyers made up.

export type Seat = 'free' | 'taken' | 'yours';
export interface Sale {
  seats: Seat[];
  stage: 'choosing' | 'held' | 'paid';
  secondsLeft: number;
  /** Seats that just went back on sale because the time ran out. */
  returned: number[];
  /** What just happened, when it needs saying. */
  news: 'lapsed' | 'beaten' | null;
}
export type SaleAction =
  | { type: 'toggle'; seat: number }
  | { type: 'hold' | 'pay' | 'release' | 'second' | 'again' }
  | { type: 'rival'; random: number };

export const openSale = (): Sale => {
  const random = randomFrom('opening night');
  return {
    seats: Array.from({ length: HOUSE.seatCount }, () => (random() < 0.3 ? 'taken' : 'free')),
    stage: 'choosing',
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
    case 'toggle': {
      const { seats, stage } = sale;
      const mine = seats[action.seat] === 'yours';
      if (stage !== 'choosing' || seats[action.seat] === 'taken') {
        return sale;
      }
      if (!mine && seatsThat(sale, 'yours').length === MOST_SEATS) {
        return sale;
      }
      return { ...sale, seats: seats.with(action.seat, mine ? 'free' : 'yours'), news: null };
    }
    case 'hold':
      return seatsThat(sale, 'yours').length > 0 && sale.stage === 'choosing'
        ? { ...sale, stage: 'held', secondsLeft: HOLD_SECONDS, news: null }
        : sale;
    case 'pay':
      return sale.stage === 'held' ? { ...sale, stage: 'paid' } : sale;
    case 'release':
      return sale.stage === 'held'
        ? { ...sale, stage: 'choosing', seats: give(sale, 'yours', 'free') }
        : sale;
    case 'second': {
      if (sale.stage !== 'held') {
        return sale;
      }
      if (sale.secondsLeft > 1) {
        return { ...sale, secondsLeft: sale.secondsLeft - 1 };
      }
      return {
        ...sale,
        stage: 'choosing',
        seats: give(sale, 'yours', 'free'),
        returned: seatsThat(sale, 'yours'),
        news: 'lapsed',
      };
    }
    case 'rival': {
      // The next buyer takes what just came back. A seat that is only picked, not held, can still be lost.
      const free = seatsThat(sale, 'free');
      const picked = sale.stage === 'choosing' ? seatsThat(sale, 'yours') : [];
      const back = sale.returned.filter((seat) => sale.seats[seat] === 'free');
      const wanted = back.length > 0 ? back : [...free, ...picked];
      const seat = wanted[Math.floor(action.random * wanted.length)];
      if (seat === undefined) {
        return sale;
      }
      return {
        ...sale,
        seats: sale.seats.with(seat, 'taken'),
        returned: back.filter((other) => other !== seat),
        news: picked.includes(seat) ? 'beaten' : sale.news,
      };
    }
    case 'again':
      return openSale();
  }
};
