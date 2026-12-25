import cors from '@fastify/cors';
import Fastify, { type FastifyInstance, type FastifyReply, LogController } from 'fastify';
import { z } from 'zod';
import {
  type NoteKey,
  readNote,
  type RoomAdmission,
  type RoomPlace,
  signNote,
} from '@kataar/shared';
import type { Rooms } from './rooms.ts';
import { speedLimit } from './speed.ts';

const roomPath = z.object({ eventId: z.uuid().toLowerCase() });
const text = z.string().min(1).max(1024);
const joining = z.object({ pass: text });
const entering = z.object({ place: text });

interface Options {
  rooms: Rooms;
  key: NoteKey;
  webUrl: string;
  now(): number;
  isReady(): Promise<boolean>;
  logger?: boolean;
}

export const buildApp = async ({
  rooms,
  key,
  webUrl,
  now,
  isReady,
  logger = false,
}: Options): Promise<FastifyInstance> => {
  // Signed notes are the largest thing anyone has to send. A line in the log for each question of a crowd would be the crowd again
  const app = Fastify({
    logger,
    bodyLimit: 4096,
    logController: new LogController({ disableRequestLogging: true }),
  });
  await app.register(cors, { origin: [webUrl], methods: ['GET', 'POST'] });
  app.addHook('onSend', async (_request, reply) => {
    reply.headers({
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof z.ZodError) {
      return refuse(reply, 400, 'room.invalid_request', UNREADABLE);
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status < 500) {
      return refuse(reply, status, 'room.invalid_request', UNREADABLE);
    }
    request.log.error(error);
    return unavailable(reply);
  });

  const countRequest = speedLimit(now);

  app.get('/healthz', () => ({ status: 'ok' }));
  app.get('/readyz', async (_request, reply) =>
    (await isReady())
      ? { status: 'ok' }
      : refuse(reply, 503, 'room.unavailable', 'Valkey does not answer'),
  );

  app.get('/rooms/:eventId', async (request, reply) => {
    const room = rooms.view(roomPath.parse(request.params).eventId);
    // Whatever the answer is. Without it, a crowd would come past the cache just when the gate is in trouble
    reply.header('cache-control', 'public, max-age=1');
    if (room === null) {
      return refuse(reply, 404, 'room.not_found', 'This event has no waiting room');
    }
    if (room === 'unread') {
      return unavailable(reply);
    }
    return reply.send(room);
  });

  app.post('/rooms/:eventId/places', async (request, reply) => {
    const { eventId } = roomPath.parse(request.params);
    const pass = await readNote(key, 'pass', joining.parse(request.body).pass, new Date(now()));
    if (pass?.eventId !== eventId) {
      return refuse(reply, 401, 'room.pass_refused', 'Sign in again to join the line.');
    }
    const wait = countRequest(pass.buyerId);
    if (wait > 0) {
      return tooOften(reply, wait);
    }
    const joined = await rooms.join(eventId, pass.buyerId);
    if (!joined) {
      return refuse(reply, 409, 'room.closed', 'Sales for this event are closed');
    }
    const { number, isNew, until } = joined;
    const place: RoomPlace = {
      place: await signNote(key, {
        purpose: 'place',
        eventId,
        buyerId: pass.buyerId,
        number,
        until,
      }),
      number,
    };
    return reply.code(isNew ? 201 : 200).send(place);
  });

  app.post('/rooms/:eventId/admissions', async (request, reply) => {
    const { eventId } = roomPath.parse(request.params);
    const place = await readNote(key, 'place', entering.parse(request.body).place, new Date(now()));
    if (place?.eventId !== eventId || place.number === null) {
      return refuse(
        reply,
        401,
        'room.place_refused',
        'Your place is not known here any more. Join the line again.',
      );
    }
    const wait = countRequest(place.buyerId);
    if (wait > 0) {
      return tooOften(reply, wait);
    }
    const answer = await rooms.admit(eventId, place.buyerId, place.number);
    if ('until' in answer) {
      const { until } = answer;
      const admission: RoomAdmission = {
        admission: await signNote(key, {
          purpose: 'admission',
          eventId,
          buyerId: place.buyerId,
          number: null,
          until,
        }),
        expiresAt: new Date(until),
      };
      return reply.header('cache-control', 'no-store').send(admission);
    }
    switch (answer.refused) {
      case 'not_called':
        return refuse(reply, 409, 'room.not_called', 'It is not your turn yet');
      case 'closed':
        return refuse(reply, 409, 'room.closed', 'Sales for this event are closed');
      case 'used':
        return refuse(
          reply,
          410,
          'room.place_used',
          'Your turn is over. Join the line again to get a new one.',
        );
      case 'full':
        return refuse(
          reply.header('retry-after', '5'),
          503,
          'room.full',
          'It is your turn, and in a moment there is room for you',
        );
    }
  });

  return app;
};

/** Only an old page, or somebody who tries things out, sends one. */
const UNREADABLE = 'Something went wrong. Load the page again.';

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
    'room.unavailable',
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
