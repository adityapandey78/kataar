import { HTTP_METHOD } from '@kataar/shared';
import apiDescription from '@kataar/sdk/openapi.json' with { type: 'json' };
import {
  account,
  activity,
  assertSignedIn,
  savePreferences,
  session,
  sessions,
  signOut,
} from './account.ts';
import { watchSeats } from './buying/live.ts';
import {
  claimFree,
  getCheckout,
  getHold,
  pay,
  placeHold,
  releaseHold,
  startCheckout,
} from './buying/orders.ts';
import { enterRoom, takePlace, viewRoom } from './buying/room.ts';
import { eventDetails, seatMap, seatsOfSection, seriesDates, storeHome } from './buying/store.ts';
import { myTickets, storeTickets, ticketCodes } from './buying/tickets.ts';
import { changeWish, myWishes, wishedEvents } from './buying/wishes.ts';
import { SIDE, SIDE_COOKIE } from './constants/demo.ts';
import { discover } from './explore/discover.ts';
import { shelves } from './explore/shelves.ts';
import { overview, suggestions } from './explore/suggestions.ts';
import { needsServer, notThere, Refusal } from './helpers/refusal.ts';
import { newVisit, readCookie, readVisit, writeVisit } from './helpers/visit.ts';
import {
  asRecorded,
  listShows,
  money,
  payouts,
  report,
  showSales,
  till,
} from './organizer/answers.ts';
import { getOrder, listOrders } from './organizer/orders.ts';
import { refundOrder } from './organizer/refunds.ts';
import { PAYMENT_WINDOW } from './payment-window.ts';
import { PLACES } from './recording.ts';
import type { Answer, Question } from './types/question.ts';

const signedIn =
  (answer: Answer): Answer =>
  (question) => {
    assertSignedIn(question);
    return answer(question);
  };

const sendPaymentWindow: Answer = () =>
  new Response(PAYMENT_WINDOW, { headers: { 'content-type': 'text/javascript' } });

const { GET, POST, PUT, DELETE } = HTTP_METHOD;
const STORE = '/v1/store/:store';
const SHOW = '/v1/events/:id';

/** The first that fits answers. */
const ROUTES: [method: string, path: string, answer: Answer][] = [
  [GET, '/v1/discover', discover],
  [GET, '/v1/discover/shelves', shelves],
  [GET, '/v1/discover/suggestions', suggestions],
  [GET, '/v1/discover/overview', overview],
  [GET, '/v1/openapi.json', () => apiDescription],

  [GET, STORE, storeHome],
  [GET, `${STORE}/events/:id`, eventDetails],
  [GET, `${STORE}/events/:id/seatmap`, seatMap],
  [GET, `${STORE}/events/:id/sections/:section/seats`, seatsOfSection],
  [GET, `${STORE}/events/:id/live`, watchSeats],
  [GET, `${STORE}/series/:id`, seriesDates],
  [POST, `${STORE}/events/:id/room-pass`, signedIn(() => ({ pass: 'demo' }))],
  [POST, `${STORE}/events/:id/holds`, signedIn(placeHold)],
  [GET, `${STORE}/holds/:id`, signedIn(getHold)],
  [DELETE, `${STORE}/holds/:id`, signedIn(releaseHold)],
  [POST, `${STORE}/holds/:id/claim`, signedIn(claimFree)],
  [POST, `${STORE}/holds/:id/checkout`, signedIn(startCheckout)],
  [GET, `${STORE}/checkouts/:id`, signedIn(getCheckout)],
  [GET, '/v1/checkout.js', sendPaymentWindow],
  [POST, '/v1/pay/:id', signedIn(pay)],
  [GET, `${STORE}/tickets`, signedIn(storeTickets)],
  [GET, `${STORE}/tickets/:id/codes`, signedIn(ticketCodes)],

  [GET, '/v1/gate/rooms/:id', viewRoom],
  [POST, '/v1/gate/rooms/:id/places', takePlace],
  [POST, '/v1/gate/rooms/:id/admissions', enterRoom],

  [GET, '/v1/account', account],
  [PUT, '/v1/account/preferences', savePreferences],
  [GET, '/v1/account/tickets', signedIn(myTickets)],
  [GET, '/v1/account/wishes', signedIn(myWishes)],
  [GET, '/v1/account/wishes/events', signedIn(wishedEvents)],
  [PUT, '/v1/account/saved/:id', signedIn(changeWish('saved', true))],
  [DELETE, '/v1/account/saved/:id', signedIn(changeWish('saved', false))],
  [PUT, '/v1/account/waits/:id', signedIn(changeWish('waits', true))],
  [DELETE, '/v1/account/waits/:id', signedIn(changeWish('waits', false))],
  [GET, '/v1/auth/get-session', session],
  [GET, '/v1/auth/list-sessions', sessions],
  [GET, '/v1/auth/passkey/list-user-passkeys', signedIn(() => [])],
  [POST, '/v1/auth/sign-out', signOut],

  [GET, '/v1/events', listShows],
  [GET, `${SHOW}/sales`, showSales],
  [GET, '/v1/orders', listOrders],
  [GET, '/v1/orders/:id', getOrder],
  [POST, '/v1/checkouts/:id/refund', refundOrder],
  [GET, '/v1/money', money],
  [GET, '/v1/payouts', payouts],
  [GET, '/v1/reports/sales', report],
  [GET, '/v1/reports/till', till],
  [GET, '/v1/audit-events', activity],
  [GET, `${SHOW}/:part`, asRecorded(({ id, part }) => `/v1/events/${id}/${part}`)],
  [GET, SHOW, asRecorded(({ id }) => `/v1/events/${id}`)],
  [GET, '/v1/:list', asRecorded(({ list }) => `/v1/${list}`)],
];
const COMPILED = ROUTES.map(([method, pathname, answer]) => ({
  method,
  pattern: new URLPattern({ pathname }),
  answer,
}));

const findRoute = (method: string, pathname: string) => {
  for (const { method: asked, pattern, answer } of COMPILED) {
    const match = asked === method ? pattern.exec({ pathname }) : null;
    if (match) {
      return { answer, params: match.pathname.groups as Record<string, string> };
    }
  }
  return null;
};

const NEVER_KEPT = { 'cache-control': 'no-store' };

const toResponse = (said: unknown): Response => {
  if (said instanceof Response) {
    return said;
  }
  return said === undefined
    ? new Response(null, { status: 204 })
    : Response.json(said, { headers: NEVER_KEPT });
};

const toRefusal = (failure: unknown): Response => {
  if (!(failure instanceof Refusal)) {
    throw failure;
  }
  const { status, code, message } = failure;
  return Response.json({ statusCode: status, code, message }, { status, headers: NEVER_KEPT });
};

/** Everything that the API, the gate and the payment provider would say. */
export const answer = async (request: Request, now = new Date()): Promise<Response> => {
  const { method, headers, url } = request;
  const { pathname, searchParams } = new URL(url);
  const cookies = headers.get('cookie');
  const visit = readVisit(cookies, newVisit(PLACES.recordedAt));
  const side = readCookie(cookies, SIDE_COOKIE);
  try {
    const route = findRoute(method, pathname);
    if (!route) {
      // What nobody can read is not there. What would change something is beyond the demo
      throw method === GET ? notThere() : needsServer();
    }
    const question: Question = {
      now,
      visit,
      params: route.params,
      query: searchParams,
      body: method === GET ? null : await request.json().catch(() => null),
      side: Object.values(SIDE).find((known) => known === side) ?? null,
    };
    const response = toResponse(await route.answer(question));
    if (question.visit !== visit) {
      response.headers.append('set-cookie', writeVisit(question.visit));
    }
    return response;
  } catch (failure) {
    return toRefusal(failure);
  }
};
