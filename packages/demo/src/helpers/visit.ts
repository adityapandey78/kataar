import { COOKIE_SECONDS, VISIT_COOKIE } from '../constants/demo.ts';
import type { Visit } from '../types/visit.ts';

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

/** Whoever changes it by hand only spoils their own visit. This is so that they get a new one, and no error on every page. */
const isVisit = (value: unknown): value is Visit => {
  const visit = value as Visit | null;
  return (
    [visit?.orders, visit?.saved, visit?.waits, visit?.refunded].every(Array.isArray) &&
    visit!.orders.every((order) => Array.isArray(order.seats) && Array.isArray(order.standing))
  );
};
