import { salesEndOf } from '@kataar/shared';
import { MOOD, SIGN } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { SOUND } from '@/common/constants/sounds';
import { formatMoney, plural } from '@/common/helpers/format';
import { toast, undo } from '@/common/helpers/toast';
import { isUnanswered, messageOf } from '@/common/services/api';
import type { Message, Says } from '@/common/types/helpers';
import type { PersonWord } from '@/modules/shows/constants/form';
import { CURRENCY, priceToMinor } from '@/modules/shows/helpers/price';
import type { Setup } from '@/modules/shows/types/services';

// What a toast says after each operation on events, venues and maps, and what the page says when no answer came

/** For what may be saved twice. The page says so, and the toast does not say otherwise. */
const unsureIfSaved = (what: string) => ({
  words: `We could not tell if it was saved: ${what}`,
  reason: 'We could not tell whether it was saved. Press Save again: that is safe.',
});

const unsureIfWorked = (name: string) => {
  const words = `We could not tell if it worked: ${name}`;
  return {
    words,
    spoken: `${words}. Press the button again. That is safe.`,
    reason: 'We could not tell whether it worked. Press the button again: that is safe.',
  };
};

export const draftSaved = (name: string): Says => {
  const { words } = unsureIfSaved(name);
  return {
    done: {
      words: `Saved as a draft: ${name}`,
      spoken: `Saved as a draft: ${name}. Buyers cannot see it.`,
    },
    failed: `Not saved: ${name}`,
    unsure: {
      words,
      spoken: `${words}. Look under Drafts before you try again.`,
      way: { words: 'Open Drafts', go: '/dashboard/shows?when=draft' },
      reason: 'We could not tell whether it was saved. Look under Drafts before you try again.',
    },
  };
};

export const changesSaved = (name: string): Says => {
  const { words } = unsureIfSaved(name);
  return {
    done: `Changes saved: ${name}`,
    failed: `Not saved: ${name}`,
    // If it was saved, saving again is refused, because the event is no longer as it was opened
    unsure: {
      words,
      spoken: `${words}. Look again before you repeat it.`,
      reason:
        'We could not tell whether it was saved. Look at the event again before you repeat it.',
    },
  };
};

/** Making it anew is refused once it would have begun, or its sales or one of its batches would have ended. The dates of a series are made from each other, so one of them cannot come back alone. */
const canComeBack = (before: Setup): boolean =>
  before.seriesId === null &&
  [
    before.startsAt,
    salesEndOf(before),
    ...before.ticketTypes.flatMap(({ batches }) => batches.flatMap(({ endsAt }) => endsAt ?? [])),
  ].every((moment) => Date.parse(moment) > Date.now());

/** `putBack` makes it once more. */
export const draftDeleted = (
  name: string,
  putBack: (before: Setup) => Promise<Pick<Setup, 'id'>>,
): Says<Setup | null> => ({
  done: (before) => ({
    words: `Deleted: ${name}`,
    spoken: `The draft of ${name} is deleted. Buyers never saw it.`,
    mark: MOOD.FAREWELL,
    ...(before &&
      canComeBack(before) && {
        way: undo({
          meanwhile: 'Putting it back',
          run: () =>
            putBack(before).then(({ id }) => ({
              words: `It is back: ${name}`,
              way: { words: 'Open it', go: `${ROUTE.EVENTS}/${id}` },
            })),
          refused: (error) => ({
            words: isUnanswered(error)
              ? 'We could not tell whether it was undone. Look under Drafts.'
              : `Not undone. ${messageOf(error)}`,
          }),
        }),
      }),
  }),
  failed: `Not deleted: ${name}`,
  unsure: unsureIfWorked(name),
});

/** `opens` is when sales open by themselves, unless buyers can buy at once. */
export const onSale = (name: string, opens: string | null): Says => ({
  done:
    opens === null
      ? {
          words: `On sale: ${name}`,
          spoken: `${name} is on sale. Buyers can see it and buy now.`,
          mark: MOOD.JOY,
          sound: SOUND.STAMP,
        }
      : {
          words: `Buyers can see it: ${name}`,
          spoken: `Buyers can see ${name}. Sales open by themselves on ${opens}.`,
          mark: MOOD.JOY,
          sound: SOUND.STAMP,
        },
  failed: `Not on sale yet: ${name}`,
  unsure: unsureIfWorked(name),
});

export const openingChanged = (name: string, opens: string): Says => ({
  done: { words: `Sales open ${opens}`, spoken: `Saved. Sales for ${name} open on ${opens}.` },
  failed: {
    words: `Not saved: when sales open for ${name}`,
    spoken: `The new opening of ${name} was not saved.`,
  },
  unsure: unsureIfSaved(`when sales open for ${name}`),
});

export const salesOpened = (name: string): Says => ({
  done: { words: `Sales are open: ${name}`, mark: MOOD.JOY, sound: SOUND.STAMP },
  failed: `Sales are not open yet: ${name}`,
  unsure: unsureIfWorked(name),
});

export const salesClosed = (name: string): Says => ({
  done: {
    words: `Sales closed: ${name}`,
    spoken: `Sales for ${name} are closed. Buyers who are paying can still finish.`,
    mark: SIGN.SALES,
  },
  failed: { words: `Sales are still open: ${name}`, mark: SIGN.ALERT },
  unsure: unsureIfWorked(name),
});

export const salesReopened = (name: string): Says => ({
  done: `Sales are open again: ${name}`,
  failed: `Sales are still closed: ${name}`,
  unsure: unsureIfWorked(name),
});

export const eventCancelled = (name: string): Says => ({
  done: {
    words: `Cancelled: ${name}`,
    spoken: `${name} is cancelled. The refunds are on their way.`,
    mark: MOOD.FAREWELL,
  },
  failed: { words: `Not cancelled: ${name}`, mark: SIGN.ALERT },
  unsure: unsureIfWorked(name),
});

/** `refunds`: "12 refunds". */
export const refundsTriedAgain = (refunds: string): Says => ({
  done: {
    words: `On their way again: ${refunds}`,
    spoken: `The payment company is asked again: ${refunds}. The page shows how far they are.`,
    mark: SIGN.REFUND,
  },
  failed: { words: `Not tried again: ${refunds}`, mark: SIGN.ALERT },
  unsure: unsureIfWorked(refunds),
});

export const descriptionSaved = (name: string): Says => ({
  done: `Description saved: ${name}`,
  failed: {
    words: `Not saved: the description of ${name}`,
    spoken: `The description of ${name} was not saved.`,
  },
  unsure: unsureIfSaved(`the description of ${name}`),
});

export const posterSaved = (name: string): Says => ({
  done: {
    words: `Poster saved: ${name}`,
    spoken: `Saved. Buyers see the new poster of ${name} within a minute.`,
  },
  failed: {
    words: `Not saved: the poster of ${name}`,
    spoken: `The poster of ${name} was not saved.`,
  },
  unsure: unsureIfSaved(`the poster of ${name}`),
});

export const peopleSaved = (name: string): Says => ({
  done: {
    words: `Saved: who is on stage at ${name}`,
    spoken: `Saved. Buyers see who is on stage at ${name} within a minute.`,
  },
  failed: {
    words: `Not saved: who is on stage at ${name}`,
    spoken: `Who is on stage at ${name} was not saved.`,
  },
  unsure: unsureIfSaved(`who is on stage at ${name}`),
});

export const typeSaved = (name: string): Says => ({
  done: {
    words: `Saved: what ${name} is`,
    spoken: `Saved. Buyers find ${name} in its new place within a minute.`,
  },
  failed: { words: `Not saved: what ${name} is`, spoken: `What ${name} is was not saved.` },
  unsure: unsureIfSaved(`what ${name} is`),
});

export const exploreSaved = (name: string, on: boolean): Says => ({
  done: on
    ? {
        words: `Saved: ${name} may be on Explore`,
        spoken: `Saved. Explore shows ${name} within a minute, once your store is checked.`,
      }
    : {
        words: `Off Explore: ${name}`,
        spoken: `${name} is off Explore within a minute. Your link and all tickets keep working.`,
      },
  failed: {
    words: `Not changed: ${name} on Explore`,
    spoken: `Whether Explore shows ${name} was not changed.`,
  },
  unsure: unsureIfWorked(name),
});

export const batchesSaved = (name: string): Says => ({
  done: {
    words: `Saved: the batches of ${name}`,
    spoken: `Saved. Buyers of ${name} see the new batches at once.`,
  },
  failed: {
    words: `Not saved: the batches of ${name}`,
    spoken: `The batches of ${name} were not saved.`,
  },
  unsure: unsureIfSaved(`the batches of ${name}`),
});

export const endSaved = (name: string): Says => ({
  done: {
    words: `Saved: when ${name} ends`,
    spoken: `Saved. Buyers read when ${name} ends within a minute.`,
  },
  failed: { words: `Not saved: when ${name} ends`, spoken: `When ${name} ends was not saved.` },
  unsure: unsureIfSaved(`when ${name} ends`),
});

export const dateMoved = (name: string, to: string): Says => ({
  done: {
    words: `Moved: ${name}`,
    spoken: `${name} is now on ${to}. Buyers we can write to get an email.`,
  },
  failed: {
    words: `Not moved: ${name}`,
    spoken: `${name} was not moved, and nobody was told anything.`,
  },
  // The same date a second time changes nothing and writes to nobody
  unsure: unsureIfWorked(name),
});

export const rulesSaved = (name: string): Says => ({
  done: {
    words: `Saved: what buyers of ${name} have to know`,
    spoken: `Saved. Buyers of ${name} read it within a minute.`,
  },
  failed: {
    words: `Not saved: what buyers of ${name} have to know`,
    spoken: `What buyers of ${name} have to know was not saved.`,
  },
  unsure: unsureIfSaved(`what buyers of ${name} have to know`),
});

export const visitSaved = (name: string): Says => ({
  done: {
    words: `Saved: what visitors of ${name} have to know`,
    spoken: `Saved. Visitors of ${name} read it within a minute.`,
  },
  failed: {
    words: `Not saved: what visitors of ${name} have to know`,
    spoken: `What visitors of ${name} have to know was not saved.`,
  },
  unsure: unsureIfSaved(`what visitors of ${name} have to know`),
});

export const venueSaved = (name: string): Says => {
  const { words } = unsureIfSaved(name);
  return {
    done: `Venue saved: ${name}`,
    failed: `Venue not saved: ${name}`,
    // A second one would be a second venue
    unsure: {
      words,
      spoken: `${words}. Look again before you repeat it.`,
      reason:
        'We could not tell whether the venue was saved. Look under Venues in another tab before you save it again.',
    },
  };
};

export const placeSaved = (venue: string): Says => ({
  done: {
    words: `Saved: the way to ${venue}`,
    spoken: `Saved. Tickets for ${venue} lead there from now on.`,
  },
  failed: { words: `Not saved: the way to ${venue}`, spoken: `The way to ${venue} was not saved.` },
  unsure: unsureIfSaved(`the way to ${venue}`),
});

export const mapSaved = (venue: string): Says => ({
  done: 'Map saved. Buyers see it within five minutes.',
  failed: { words: `Not saved: the map of ${venue}`, spoken: `The map of ${venue} was not saved.` },
  unsure: unsureIfSaved(`the map of ${venue}`),
});

/** `putBack` saves the map that was there. */
export const mapTakenAway = (
  { id, name }: { id: string; name: string },
  putBack: () => Promise<unknown>,
): Says => ({
  done: {
    words: 'Map taken away. Buyers choose from a list.',
    spoken:
      'The map is taken away. Buyers choose from a list of sections. "Put it back" is at the top of the page.',
    mark: MOOD.FAREWELL,
    way: undo({
      // The editor has an "Undo" of its own, for the drawing
      words: 'Put it back',
      meanwhile: 'Putting it back',
      run: () =>
        putBack().then(() => ({ words: 'The map is back. Buyers see it within five minutes.' })),
      refused: (error) => ({
        words: isUnanswered(error)
          ? 'We could not tell whether it was undone.'
          : `Not undone. ${messageOf(error)}`,
        way: { words: 'Open the map', go: `${ROUTE.VENUES}/${id}` },
      }),
    }),
  },
  failed: `The map is still there: ${name}`,
  unsure: unsureIfWorked(name),
});

const WHERE_UNDO_IS = 'Undo is at the top of the page.';

/** For what only a form knows. It goes back in the same moment, so there is nothing to wait for and nothing that can fail. */
const backAtOnce = (putBack: () => void, { words, ...rest }: Message): Message['way'] => ({
  words: 'Undo',
  go: () => {
    putBack();
    toast(words, rest);
  },
});

const removed = (called: string, putBack: () => void): Message => {
  const words = `Removed: ${called}`;
  return {
    words,
    spoken: `${words}. ${WHERE_UNDO_IS}`,
    mark: MOOD.FAREWELL,
    way: backAtOnce(putBack, {
      words: 'It is back',
      spoken: `${called.charAt(0).toUpperCase()}${called.slice(1)} is back`,
    }),
  };
};

export const sectionRemoved = (typedName: string, number: number, putBack: () => void) =>
  removed(typedName.trim() || `section ${number}`, putBack);
export const personRemoved = (
  what: PersonWord,
  typedName: string,
  number: number,
  putBack: () => void,
) => removed(typedName.trim() || `${what} ${number}`, putBack);
export const datesAdded = (name: string, count: number): Says => ({
  done: {
    words: `Added: ${plural(count, 'date')} of ${name}`,
    spoken: `Added: ${plural(count, 'date')} of ${name}. They are drafts until you put them on sale.`,
  },
  failed: { words: `No dates added: ${name}`, spoken: `No dates were added to ${name}.` },
  // Dates that are there already are refused, so nothing is there twice
  unsure: unsureIfSaved(`more dates of ${name}`),
});

/** `date` as in "Sat 23 Jan". */
export const dateTakenOut = (date: string, putBack: () => void): Message => {
  const words = `${date} is taken out`;
  return {
    words,
    spoken: `${words}. ${WHERE_UNDO_IS}`,
    mark: MOOD.FAREWELL,
    way: backAtOnce(putBack, { words: `${date} is back` }),
  };
};

/** `price` as it was typed, so it may be none. */
export const samePrice = (price: string, sections: number, putBack: () => void): Message => {
  const minor = priceToMinor(price);
  const way = backAtOnce(putBack, { words: 'The prices are as they were' });
  if (minor === null) {
    return {
      words: `Same price for all ${sections} sections`,
      spoken: `Every section has the same price now. ${WHERE_UNDO_IS}`,
      way,
    };
  }
  const amount = formatMoney(minor, CURRENCY);
  return {
    words: `${amount} for all ${sections} sections`,
    spoken: `Every section now costs ${amount}. ${WHERE_UNDO_IS}`,
    way,
  };
};
