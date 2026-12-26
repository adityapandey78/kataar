import cors from '@fastify/cors';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  LogController,
} from 'fastify';
import { z } from 'zod';
import {
  TOKEN_PURPOSE,
  verifyToken,
  ROOM_ERROR,
  type RoomAdmission,
  type RoomPlace,
  signToken,
} from '@kataar/shared';
import { ROOM_REFUSAL, type RoomRefusal, ROOMS_UNREAD } from './constants/room.ts';
import { createRequestLimiter } from './speed.ts';
import type { AppOptions, RequestLimiter } from './types/gate.ts';

const roomPath = z.object({ eventId: z.uuid().toLowerCase() });
const text = z.string().min(1).max(1024);
const joinBody = z.object({ pass: text });
const admitBody = z.object({ place: text });

export const buildApp = async (options: AppOptions): Promise<FastifyInstance> => {
  // Signed notes are the largest thing anyone has to send. A line in the log for each question of a crowd would be the crowd again
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 4096,
    logController: new LogController({ disableRequestLogging: true }),
  });
  await app.register(cors, { origin: [options.webUrl], methods: ['GET', 'POST'] });
  app.addHook('onSend', async (_request, reply) => {
    reply.headers({
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
  });
  app.setErrorHandler(answerError);

  // One count for both routes: a page that joins and one that asks to be let in are the same account
  const countRequest = createRequestLimiter(options.now);
  addHealthRoutes(app, options);
  addViewRoute(app, options);
  addJoinRoute(app, options, countRequest);
  addAdmitRoute(app, options, countRequest);
  return app;
};

const answerError = (error: unknown, request: FastifyRequest, reply: FastifyReply) => {
  if (error instanceof z.ZodError) {
    return refuse(reply, 400, ROOM_ERROR.INVALID_REQUEST, UNREADABLE);
  }
  const status = (error as { statusCode?: number }).statusCode ?? 500;
  if (status < 500) {
    return refuse(reply, status, ROOM_ERROR.INVALID_REQUEST, UNREADABLE);
  }
  request.log.error(error);
  return unavailable(reply);
};

const addHealthRoutes = (app: FastifyInstance, { isReady }: AppOptions): void => {
  app.get('/healthz', () => ({ status: 'ok' }));
  app.get('/readyz', async (_request, reply) =>
    (await isReady())
      ? { status: 'ok' }
      : refuse(reply, 503, ROOM_ERROR.UNAVAILABLE, 'Valkey does not answer'),
  );
};

/** What everybody who waits asks, again and again. */
const addViewRoute = (app: FastifyInstance, { rooms }: AppOptions): void => {
  app.get('/rooms/:eventId', async (request, reply) => {
    const room = rooms.view(roomPath.parse(request.params).eventId);
    // Whatever the answer is. Without it, a crowd would come past the cache just when the gate is in trouble
    reply.header('cache-control', 'public, max-age=1');
    if (room === null) {
      return refuse(reply, 404, ROOM_ERROR.NOT_FOUND, 'This event has no waiting room');
    }
    if (room === ROOMS_UNREAD) {
      return unavailable(reply);
    }
    return reply.send(room);
  });
};

/** A pass from the API becomes a place in the queue. */
const addJoinRoute = (
  app: FastifyInstance,
  { rooms, key, now }: AppOptions,
  countRequest: RequestLimiter,
): void => {
  app.post('/rooms/:eventId/places', async (request, reply) => {
    const { eventId } = roomPath.parse(request.params);
    const { pass } = joinBody.parse(request.body);
    const checkedPass = await verifyToken(key, TOKEN_PURPOSE.PASS, pass, new Date(now()));
    if (checkedPass?.eventId !== eventId) {
      return refuse(reply, 401, ROOM_ERROR.PASS_REFUSED, 'Sign in again to join the line.');
    }
    const { buyerId } = checkedPass;
    const secondsToWait = countRequest(buyerId);
    if (secondsToWait > 0) {
      return tooOften(reply, secondsToWait);
    }
    const joined = await rooms.join(eventId, buyerId);
    if (!joined) {
      return refuse(reply, 409, ROOM_ERROR.CLOSED, SALES_CLOSED);
    }
    const { number, isNew, until } = joined;
    const place: RoomPlace = {
      place: await signToken(key, {
        purpose: TOKEN_PURPOSE.PLACE,
        eventId,
        buyerId,
        number,
        until,
      }),
      number,
    };
    return reply.code(isNew ? 201 : 200).send(place);
  });
};

/** A place that was called becomes an admission, which the API checks when its buyer holds tickets. */
const addAdmitRoute = (
  app: FastifyInstance,
  { rooms, key, now }: AppOptions,
  countRequest: RequestLimiter,
): void => {
  app.post('/rooms/:eventId/admissions', async (request, reply) => {
    const { eventId } = roomPath.parse(request.params);
    const { place } = admitBody.parse(request.body);
    const checkedPlace = await verifyToken(key, TOKEN_PURPOSE.PLACE, place, new Date(now()));
    if (checkedPlace?.eventId !== eventId || checkedPlace.number === null) {
      return refuse(
        reply,
        401,
        ROOM_ERROR.PLACE_REFUSED,
        'Your place is not known here any more. Join the line again.',
      );
    }
    const { buyerId, number } = checkedPlace;
    const secondsToWait = countRequest(buyerId);
    if (secondsToWait > 0) {
      return tooOften(reply, secondsToWait);
    }
    const answer = await rooms.admit(eventId, buyerId, number);
    if ('refused' in answer) {
      return refuseAdmission(reply, answer.refused);
    }
    const { until } = answer;
    const admission: RoomAdmission = {
      admission: await signToken(key, {
        purpose: TOKEN_PURPOSE.ADMISSION,
        eventId,
        buyerId,
        number: null,
        until,
      }),
      expiresAt: new Date(until),
    };
    return reply.header('cache-control', 'no-store').send(admission);
  });
};

const refuseAdmission = (reply: FastifyReply, reason: RoomRefusal) => {
  switch (reason) {
    case ROOM_REFUSAL.NOT_CALLED:
      return refuse(reply, 409, ROOM_ERROR.NOT_CALLED, 'It is not your turn yet');
    case ROOM_REFUSAL.CLOSED:
      return refuse(reply, 409, ROOM_ERROR.CLOSED, SALES_CLOSED);
    case ROOM_REFUSAL.USED:
      return refuse(
        reply,
        410,
        ROOM_ERROR.PLACE_USED,
        'Your turn is over. Join the line again to get a new one.',
      );
    case ROOM_REFUSAL.FULL:
      return refuse(
        reply.header('retry-after', '5'),
        503,
        ROOM_ERROR.FULL,
        'It is your turn, and in a moment there is room for you',
      );
  }
};

/** Only an old page, or somebody who tries things out, sends one. */
const UNREADABLE = 'Something went wrong. Load the page again.';
const SALES_CLOSED = 'Sales for this event are closed';

/** The same shape as the API's errors. Not kept by a cache unless the route says so: what is refused now may be right in a second. */
const refuse = (reply: FastifyReply, statusCode: number, code: string, message: string) => {
  if (!reply.hasHeader('cache-control')) {
    reply.header('cache-control', 'no-store');
  }
  return reply.code(statusCode).send({ statusCode, code, message });
};

const unavailable = (reply: FastifyReply) =>
  refuse(
    reply.header('retry-after', '5'),
    503,
    ROOM_ERROR.UNAVAILABLE,
    'The waiting room does not answer now. Your place is kept; try again',
  );

/** The API's code for it. */
const tooOften = (reply: FastifyReply, seconds: number) =>
  refuse(
    reply.header('retry-after', String(seconds)),
    429,
    'rate_limited',
    'Too many requests came from your account. Wait a few seconds, then try again.',
  );
