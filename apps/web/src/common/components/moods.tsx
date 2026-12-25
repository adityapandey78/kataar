import type { ComponentType } from 'react';
import { Alert, Clock, Info, Mail, People, Return, Rope, Rupee } from '@/common/components/icons';
import { MOOD, type Mood, SIGN, type Sign } from '@/common/constants/moods';
import '@/common/components/messages.css';

/** A whole ticket, 24 by 24, with a bite in either side where the mouth is. */
const TICKET = 'M2.25 1.5h19.5v11.25a2.25 2.25 0 0 0 0 4.5v5.25H2.25v-5.25a2.25 2.25 0 0 0 0-4.5z';

interface Face {
  /** Eyes and mouth. They are holes, so what lies behind the ticket shows through. */
  holes: string;
  /** Left out: a whole ticket. */
  paper?: string;
  /** Degrees. */
  lean?: number;
  /** A piece that has come off and moves by itself. */
  piece?: string;
}

/**
 * The ticket's own faces. The eyes are two strokes of the house line, and the mouth lies between the two bites.
 * Only for news about the reader by which nobody loses. Money, and what happens to somebody else, get a sign.
 */
const FACES: Readonly<Record<Mood, Face>> = {
  /** It is yours, it is live. */
  [MOOD.JOY]: {
    lean: -8,
    holes:
      'M6.75 5.25h2.25v4.5h-2.25zM15 5.25h2.25v4.5h-2.25zM6.75 12.75h10.5a5.25 5.25 0 0 1-10.5 0z',
  },
  /** Come in: it opens like a door. */
  [MOOD.WELCOME]: {
    paper: 'M2.25 4.5l19.5-3v11.25a2.25 2.25 0 0 0 0 4.5v5.25l-19.5-3v-2.25a2.25 2.25 0 0 0 0-4.5z',
    holes:
      'M6.75 6.5h2.25v4.5h-2.25zM15 6.5h2.25v4.5h-2.25zM7.1 14.88A6.13 6.13 0 0 0 16.9 14.88L15.1 13.52A3.88 3.88 0 0 1 8.9 13.52z',
  },
  /** Done as you asked. */
  [MOOD.NOD]: {
    holes:
      'M4.2 8.07A4.13 4.13 0 0 0 10.8 8.07L9 6.72A1.88 1.88 0 0 1 6 6.72zM13.2 8.07A4.13 4.13 0 0 0 19.8 8.07L18 6.72A1.88 1.88 0 0 1 15 6.72zM7.62 15.25A5.58 5.58 0 0 0 16.38 15.25L14.62 13.85A3.33 3.33 0 0 1 9.38 13.85z',
  },
  /** You are protected: a shield. */
  [MOOD.SAFE]: {
    paper:
      'M2.25 1.5h19.5v7.5a2.25 2.25 0 0 0 0 4.5v3.75L12 23.25l-9.75-6v-3.75a2.25 2.25 0 0 0 0-4.5z',
    holes:
      'M6.75 5.25h2.25v4.5h-2.25zM15 5.25h2.25v4.5h-2.25zM7.72 14.71A6.2 6.2 0 0 0 16.28 14.71L14.72 13.09A3.95 3.95 0 0 1 9.28 13.09z',
  },
  /** You let something go: its stub comes off and waves. */
  [MOOD.FAREWELL]: {
    lean: -3,
    paper: 'M2.25.75h19.5v11.25a2.25 2.25 0 0 0-2.25 2.25h-15a2.25 2.25 0 0 0-2.25-2.25z',
    holes:
      'M6.75 3.5h2.25v3.75h-2.25zM15 3.5h2.25v3.75h-2.25zM8.14 10.42A5.04 5.04 0 0 0 15.86 10.42L14.14 8.98A2.79 2.79 0 0 1 9.86 8.98z',
    piece: 'M4.5 16.5h15a2.25 2.25 0 0 0 2.25 2.25v2.25H2.25v-2.25a2.25 2.25 0 0 0 2.25-2.25z',
  },
  /** Your place is kept: it looks up, and waits. */
  [MOOD.PATIENCE]: {
    holes:
      'M9 3.75h2.25v3.75h-2.25zM17.25 3.75h2.25v3.75h-2.25zM8.27 15.51A5.77 5.77 0 0 0 15.73 15.51L14.27 13.79A3.52 3.52 0 0 1 9.73 13.79z',
  },
  /** Our fault: its mouth is a tear. */
  [MOOD.OOPS]: {
    lean: 5,
    holes:
      'M6.75 5.25h2.25v4.5h-2.25zM15 5.25h2.25v4.5h-2.25zM7.21 17.28L9.25 15.42L12 17.92L14.75 15.42L16.79 17.28L18.21 15.72L14.75 12.58L12 15.08L9.25 12.58L5.79 15.72z',
  },
  /** You just missed it. */
  [MOOD.PITY]: {
    lean: 6,
    holes:
      'M5.25 9l4.5-2.25v2.25l-4.5 2.25zM14.25 6.75l4.5 2.25v2.25l-4.5-2.25zM8.38 16.69A4.68 4.68 0 0 1 15.62 16.69L13.88 18.11A2.43 2.43 0 0 0 10.12 18.11z',
  },
};

const SIGNS: Readonly<Record<Sign, ComponentType<{ className?: string }>>> = {
  [SIGN.ALERT]: Alert,
  [SIGN.MAIL]: Mail,
  [SIGN.MONEY]: Rupee,
  [SIGN.NOTE]: Info,
  [SIGN.PERSON]: People,
  [SIGN.REFUND]: Return,
  [SIGN.SALES]: Rope,
  [SIGN.TIME]: Clock,
};

/** What stands on the stub of a message: a face, or a plain sign where a face would be wrong. */
export type Mark = Mood | Sign;

const isMood = (mark: Mark): mark is Mood => mark in FACES;

/** Hidden from screen readers, so the words must say it too. A face moves once, when it arrives. */
export const Figure = ({ of }: { of: Mark }) => {
  if (!isMood(of)) {
    const Sign = SIGNS[of];
    return <Sign className="size-6" />;
  }
  const { holes, paper = TICKET, lean = 0, piece }: Face = FACES[of];
  return (
    <svg aria-hidden data-mood={of} viewBox="0 0 24 24" className="mood" fill="currentColor">
      <path transform={`rotate(${lean} 12 12)`} fillRule="evenodd" d={paper + holes} />
      {piece && <path className="mood-piece" d={piece} />}
    </svg>
  );
};
