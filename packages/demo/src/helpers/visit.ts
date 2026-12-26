import { MAX_TICKETS_PER_HOLD } from '@kataar/shared';
import { COOKIE_SECONDS, VISIT_COOKIE } from '../constants/demo.ts';
import type { DemoOrder, Visit } from '../types/visit.ts';

const MAX_ORDERS = 15;

export const newVisit = (recording: string): Visit => ({
  recording,
  orders: [],
  saved: [],
  waits: [],
  refunded: [],
  preferences: null,
});

/** `start` for whoever comes for the first time, or with a cookie that says nothing any more. */
export const readVisit = (cookies: string | null, start: Visit): Visit => {
  try {
    const visit: unknown = JSON.parse(atob(readCookie(cookies, VISIT_COOKIE) ?? ''));
    return isVisit(visit) && visit.recording === start.recording ? visit : start;
  } catch {
    return start;
  }
};

export const writeVisit = ({ orders, refunded, ...visit }: Visit): string => {
  const kept = {
    ...visit,
    orders: orders.slice(-MAX_ORDERS),
    refunded: refunded.slice(-MAX_ORDERS),
  };
  return `${VISIT_COOKIE}=${btoa(JSON.stringify(kept))}; Path=/; Max-Age=${COOKIE_SECONDS}; SameSite=Lax; HttpOnly`;
};

export const readCookie = (cookies: string | null, name: string): string | undefined =>
  cookies
    ?.split('; ')
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);

/** Wide enough for every place and moment here, and small enough for a date. */
const isNumber = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 32;
const areNumbers = (values: unknown): values is number[] =>
  Array.isArray(values) && values.every(isNumber);

const isOrder = (value: unknown): value is DemoOrder => {
  const order = value as DemoOrder | null;
  return (
    areNumbers([order?.n, order?.event, order?.heldAt, order?.paidAt ?? 0]) &&
    areNumbers(order!.seats) &&
    Array.isArray(order!.standing) &&
    order!.standing.every((line) => areNumbers(line) && line.length === 2) &&
    ticketsIn(order!) <= MAX_TICKETS_PER_HOLD
  );
};

export const ticketsIn = ({ seats, standing }: Pick<DemoOrder, 'seats' | 'standing'>): number =>
  seats.length + standing.reduce((sum, [, quantity]) => sum + quantity, 0);

/** Anybody can write their own cookie, and one with a hundred million tickets in it would stop the server for everybody. */
const isVisit = (value: unknown): value is Visit => {
  const visit = value as Visit | null;
  return (
    [visit?.saved, visit?.waits, visit?.refunded].every(areNumbers) &&
    Array.isArray(visit!.orders) &&
    visit!.orders.length <= MAX_ORDERS &&
    visit!.orders.every(isOrder)
  );
};
