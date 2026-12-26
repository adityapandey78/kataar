import { TYPE_NAMES } from '../constants/event-type-names.ts';
import { TYPE_WORDS } from '../constants/event-type-words.ts';
import type { EventType } from '../constants/event-types.ts';

/** Without accents, capitals and signs: "Children's stand-up" is childrens, stand, up. */
export const wordsOf = (text: string): string[] =>
  text
    .normalize('NFD')
    .replaceAll(/[\p{Diacritic}'’]/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** Everything a type is called, each in its words. */
export const phrasesOf = (type: EventType): string[][] =>
  [TYPE_NAMES[type].many, TYPE_NAMES[type].one, ...TYPE_WORDS[type].words.split(', ')].map(wordsOf);

/** The first word from which on the phrase goes on like this, or -1. Spaces and hyphens do not count, so "standup" finds "stand-up". */
export const indexOfMatchingWord = (phrase: string[], typed: string): number =>
  phrase.findIndex((_, i) => phrase.slice(i).join('').startsWith(typed));

/** How far a phrase is from what was typed. 0: it is the phrase. 1: the phrase begins with it. 2: a later word of it does. */
export const matchRank = (phrase: string[], typed: string): number => {
  const at = indexOfMatchingWord(phrase, typed);
  if (at !== 0) {
    return at === -1 ? Infinity : 2;
  }
  return phrase.join('') === typed ? 0 : 1;
};
