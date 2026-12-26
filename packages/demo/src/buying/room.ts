import {
  ADMISSION_MS,
  indiaDay,
  type Json,
  ROOM_ERROR,
  ROOM_STATE,
  type RoomAdmission,
  type RoomPlace,
  type RoomView,
  startOfIndiaDay,
} from '@kataar/shared';
import { notThere, Refusal } from '../helpers/refusal.ts';
import { findEvent } from '../recording.ts';
import type { Answer, Question } from '../types/question.ts';

/** With both, whoever joins waits a quarter of a minute: enough to see the queue move, and nobody leaves. */
const CALLED_PER_SECOND = 4;
const AHEAD_OF_NEW = 60;

/** Worked out from the clock, so nobody has to remember who is in the queue. */
const calledBy = (now: Date): number =>
  Math.floor(
    ((now.getTime() - startOfIndiaDay(indiaDay(now)).getTime()) / 1000) * CALLED_PER_SECOND,
  );

const roomOf = ({ params, now }: Question) => {
  const { details } = findEvent(params.id, now);
  if (!details.waitingRoom) {
    throw notThere();
  }
  return details;
};

export const viewRoom: Answer = (question): Json<RoomView> => {
  const { now } = question;
  const { salesOpenAt } = roomOf(question);
  const isOpen = salesOpenAt === null;
  return {
    state: isOpen ? ROOM_STATE.OPEN : ROOM_STATE.WAITING,
    opensAt: salesOpenAt,
    called: isOpen ? calledBy(now) : 0,
    // The numbers begin anew each day. A page that still has one of yesterday sees another draw, and lets it go
    commitment: `demo ${indiaDay(now)}`,
    // Whoever comes after the draw keeps their number
    draw: isOpen ? { seed: 'demo', size: 1 } : null,
    now: now.toISOString(),
  };
};

export const takePlace: Answer = (question): RoomPlace => {
  roomOf(question);
  const number = calledBy(question.now) + AHEAD_OF_NEW;
  return { place: String(number), number };
};

export const enterRoom: Answer = (question): Json<RoomAdmission> => {
  roomOf(question);
  const { place } = (question.body ?? {}) as { place?: unknown };
  if (!(Number(place) <= calledBy(question.now))) {
    throw new Refusal(409, ROOM_ERROR.NOT_CALLED, 'It is not your turn yet');
  }
  return {
    admission: 'demo',
    expiresAt: new Date(question.now.getTime() + ADMISSION_MS).toISOString(),
  };
};
