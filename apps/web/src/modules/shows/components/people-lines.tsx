import type { PeopleList } from '@/modules/shows/constants/form';
import type { Named } from '@/modules/shows/types/components';

const inWords = (people: Named[]) =>
  people
    .map(({ name, role }) => (role?.trim() ? `${name.trim()} (${role.trim()})` : name.trim()))
    .join(', ');

/** Whom an event names, for its organizer. Nothing for an event that names nobody. */
export const PeopleLines = ({ performers, sponsors }: Record<PeopleList, Named[]>) => (
  <>
    {performers.length > 0 && <Said what="On stage">{inWords(performers)}</Said>}
    {sponsors.length > 0 && <Said what="Supported by">{inWords(sponsors)}</Said>}
  </>
);

const Said = ({ what, children }: { what: string; children: string }) => (
  <p className="mt-4 max-w-xl leading-relaxed break-words text-mute first:mt-0">
    <strong className="block text-ink">{what}</strong>
    {children}
  </p>
);
