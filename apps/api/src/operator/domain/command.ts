import { EVENT_TYPES, type EventType } from '@kataar/shared';
import { MAX_RULING_REASON, REPORT_ANSWERS, type ReportAnswer } from '@/common/constants/trust.js';

/** What somebody at Kataar can have done, by command line. */
export type Command =
  | { name: 'list' }
  | { name: 'numbers' }
  | { name: 'approve'; store: string }
  | { name: 'not-yet'; store: string; reason: string }
  | { name: 'off-explore' | 'stop'; eventId: string; reason: string }
  | { name: 'take-picture'; eventId: string; of: string }
  | { name: 'take-greeting'; eventId: string; greetingId: string }
  | {
      name: 'on-explore' | 'open' | 'take-poster' | 'take-video' | 'pick' | 'unpick';
      eventId: string;
    }
  | { name: 'move'; eventId: string; type: EventType }
  | { name: 'answer'; reportId: string; answer: ReportAnswer; text: string | null };

export const HELP = `pnpm operator list                                  who waits for a check, open reports, and what is picked
pnpm operator numbers                               the last four weeks of Explore: tickets, searches, listings
pnpm operator approve <store>                       Explore shows this organizer from now on
pnpm operator not-yet <store> "<what is missing>"   they read this sentence
pnpm operator off-explore <event> "<why>"           its page and its sales go on
pnpm operator on-explore <event>
pnpm operator stop <event> "<why>"                  nobody can buy, its money stays here, and everybody with a ticket is told
pnpm operator open <event>                          the end of that
pnpm operator take-poster <event>                   the drawn poster again
pnpm operator take-picture <event> "<name>"         no picture next to that performer or sponsor. Also takes the id of the entry
pnpm operator take-video <event>                    no video of the organizer any more
pnpm operator take-greeting <event> <greeting>      the same for the greeting of one performer
pnpm operator move <event> <type>                   such as: move <event> treks
pnpm operator pick <event>                          onto the shelf "Picked by Kataar", with all dates on sale. Again for dates added since. Never for money
pnpm operator unpick <event>
pnpm operator answer <report> <answer> ["<more>"]   ${REPORT_ANSWERS.join(' | ')}

<store> is the end of its address, and "<why>" is one or two whole sentences that the organizer reads as they are.
`;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Null when it is not a whole command: nothing is done by halves, or to the wrong event. */
export const readCommand = ([name, about = '', ...rest]: string[]): Command | null => {
  const words = rest.join(' ').trim();
  const isEvent = UUID.test(about);
  const isReason = words.length > 0 && words.length <= MAX_RULING_REASON;
  switch (name) {
    case 'list':
    case 'numbers':
      return { name };
    case 'approve':
      return about && !words ? { name, store: about } : null;
    case 'not-yet':
      return about && isReason ? { name, store: about, reason: words } : null;
    case 'off-explore':
    case 'stop':
      return isEvent && isReason ? { name, eventId: about, reason: words } : null;
    case 'on-explore':
    case 'open':
    case 'take-poster':
    case 'take-video':
    case 'pick':
    case 'unpick':
      return isEvent && !words ? { name, eventId: about } : null;
    case 'take-picture':
      return isEvent && words ? { name, eventId: about, of: words } : null;
    case 'take-greeting':
      return isEvent && UUID.test(words) ? { name, eventId: about, greetingId: words } : null;
    case 'move': {
      const type = EVENT_TYPES.find((one) => one === words);
      return isEvent && type ? { name, eventId: about, type } : null;
    }
    case 'answer': {
      const answer = REPORT_ANSWERS.find((one) => one === rest[0]);
      const text = rest.slice(1).join(' ').trim();
      return isEvent && answer && text.length <= MAX_RULING_REASON
        ? { name, reportId: about, answer, text: text || null }
        : null;
    }
    default:
      return null;
  }
};
