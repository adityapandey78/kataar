import type { ActionMessages } from '@/common/types/helpers';
import { notSaved } from '@/modules/shows/helpers/message-parts';

export const descriptionSaved = (name: string): ActionMessages => ({
  success: `Description saved: ${name}`,
  ...notSaved(`the description of ${name}`),
});

export const posterSaved = (name: string): ActionMessages => ({
  success: {
    text: `Poster saved: ${name}`,
    screenReaderText: `Saved. Buyers see the new poster of ${name} within a minute.`,
  },
  ...notSaved(`the poster of ${name}`),
});

export const peopleSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: who is on stage at ${name}`,
    screenReaderText: `Saved. Buyers see who is on stage at ${name} within a minute.`,
  },
  ...notSaved(`who is on stage at ${name}`),
});

export const typeSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: what ${name} is`,
    screenReaderText: `Saved. Buyers find ${name} in its new place within a minute.`,
  },
  ...notSaved(`what ${name} is`),
});

export const batchesSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: the batches of ${name}`,
    screenReaderText: `Saved. Buyers of ${name} see the new batches at once.`,
  },
  ...notSaved(`the batches of ${name}`, 'were'),
});

export const endSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: when ${name} ends`,
    screenReaderText: `Saved. Buyers read when ${name} ends within a minute.`,
  },
  ...notSaved(`when ${name} ends`),
});

export const rulesSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: what buyers of ${name} have to know`,
    screenReaderText: `Saved. Buyers of ${name} read it within a minute.`,
  },
  ...notSaved(`what buyers of ${name} have to know`),
});

export const visitSaved = (name: string): ActionMessages => ({
  success: {
    text: `Saved: what visitors of ${name} have to know`,
    screenReaderText: `Saved. Visitors of ${name} read it within a minute.`,
  },
  ...notSaved(`what visitors of ${name} have to know`),
});
