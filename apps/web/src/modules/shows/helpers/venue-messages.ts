import { MOOD } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { undoAction } from '@/common/helpers/toast';
import type { ActionMessages } from '@/common/types/helpers';
import { notSaved, unsureIfSaved, unsureIfWorked } from '@/modules/shows/helpers/message-parts';

export const venueSaved = (name: string): ActionMessages => {
  const { text } = unsureIfSaved(name);
  return {
    success: `Venue saved: ${name}`,
    failure: `Venue not saved: ${name}`,
    // A second one would be a second venue
    unknownOutcome: {
      text,
      screenReaderText: `${text}. Look again before you repeat it.`,
      reason:
        'We could not tell whether the venue was saved. Look under Venues in another tab before you save it again.',
    },
  };
};

export const placeSaved = (venueName: string): ActionMessages => ({
  success: {
    text: `Saved: the way to ${venueName}`,
    screenReaderText: `Saved. Tickets for ${venueName} lead there from now on.`,
  },
  ...notSaved(`the way to ${venueName}`),
});

export const mapSaved = (venueName: string): ActionMessages => ({
  success: 'Map saved. Buyers see it within five minutes.',
  ...notSaved(`the map of ${venueName}`),
});

export const mapRemoved = (
  { id, name }: { id: string; name: string },
  putBack: () => Promise<unknown>,
): ActionMessages => ({
  success: {
    text: 'Map taken away. Buyers choose from a list.',
    screenReaderText:
      'The map is taken away. Buyers choose from a list of sections. "Put it back" is at the top of the page.',
    icon: MOOD.FAREWELL,
    action: undoAction({
      // The editor has an "Undo" of its own, for the drawing
      label: 'Put it back',
      progressText: 'Putting it back',
      undo: async () => {
        await putBack();
        return { text: 'The map is back. Buyers see it within five minutes.' };
      },
      whereToLook: { label: 'Open the map', target: `${ROUTE.VENUES}/${id}` },
    }),
  },
  failure: `The map is still there: ${name}`,
  unknownOutcome: unsureIfWorked(name),
});
