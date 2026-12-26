import { found, Refusal } from '../helpers/refusal.ts';
import { answerTo, asOfNow } from '../recording.ts';
import { DEMO_ERROR, SIDE } from '../constants/demo.ts';
import type { Question } from '../types/question.ts';

export const assertOrganizer = ({ side }: Pick<Question, 'side'>): void => {
  if (side !== SIDE.ORGANIZER) {
    throw new Refusal(401, DEMO_ERROR.SIGNED_OUT, 'Come in as the organizer first');
  }
};

/** What Meera was answered, moved to today. */
export const recorded = <T>(question: Pick<Question, 'side' | 'now'>, path: string): T => {
  assertOrganizer(question);
  return asOfNow(found(answerTo(SIDE.ORGANIZER, path)), question.now) as T;
};
