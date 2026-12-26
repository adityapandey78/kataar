import type { PeopleList } from '@/modules/shows/constants/form';
import type { NamedPerson } from '@/modules/shows/types/components';

const peopleText = (people: NamedPerson[]) =>
  people
    .map(({ name, role }) => (role?.trim() ? `${name.trim()} (${role.trim()})` : name.trim()))
    .join(', ');

export const PeopleLines = ({ performers, sponsors }: Record<PeopleList, NamedPerson[]>) => (
  <>
    {performers.length > 0 && <PeopleLine what="On stage">{peopleText(performers)}</PeopleLine>}
    {sponsors.length > 0 && <PeopleLine what="Supported by">{peopleText(sponsors)}</PeopleLine>}
  </>
);

const PeopleLine = ({ what, children }: { what: string; children: string }) => (
  <p className="mt-4 max-w-xl leading-relaxed break-words text-mute first:mt-0">
    <strong className="block text-ink">{what}</strong>
    {children}
  </p>
);
