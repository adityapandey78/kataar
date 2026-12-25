import { type EventPeople, isWebAddress, type Json, type Picture } from '@kataar/shared';
import type { Errors } from '@/modules/shows/helpers/event-form';

/** One name on the bill, or one sponsor, as it is typed. */
export interface PersonForm {
  /** Tells the fields apart, and says whose picture is on its way. */
  key: string;
  /** Not for somebody who was never saved. Sent back, it keeps everything else that belongs to the entry. */
  id?: string;
  name: string;
  role: string;
  /** Of a sponsor. */
  link: string;
  picture: Picture | null;
}

export type PeopleKind = keyof EventPeople;
export type PeopleForm = Record<PeopleKind, PersonForm[]>;

export const NOBODY: PeopleForm = { performers: [], sponsors: [] };

let made = 0;
export const newPerson = (): PersonForm => ({ key: `new-${++made}`, name: '', role: '', link: '', picture: null });

export function peopleFrom({ performers, sponsors }: Json<EventPeople>): PeopleForm {
  const typed = ({ id, name, role, picture, link = null }: Json<EventPeople>['performers'][number] & { link?: string | null }): PersonForm => ({ key: id, id, name, role: role ?? '', link: link ?? '', picture });
  return { performers: performers.map(typed), sponsors: sponsors.map(typed) };
}

/** Somebody pressed "Add" and left the fields empty. That is no mistake, and nothing to send. */
const isSomebody = ({ name, role, link, picture }: PersonForm) => Boolean(name.trim() || role.trim() || link.trim() || picture);

/** People type "chai.example", as they say it. */
function addressOf(typed: string): string {
  const link = typed.trim();
  return link.includes('://') ? link : `https://${link}`;
}

export function peopleErrors(people: PeopleForm): Errors {
  const errors: Errors = {};
  for (const list of Object.values(people)) {
    const names = new Set<string>();
    for (const { key, name, link } of list.filter(isSomebody)) {
      const called = name.trim().toLowerCase();
      if (!called) errors[`person:${key}`] = 'Type the name, or remove it.';
      else if (names.has(called)) errors[`person:${key}`] = 'Two fields say the same name.';
      names.add(called);
      if (link.trim() && !isWebAddress(addressOf(link))) errors[`link:${key}`] = 'Use a whole address, such as https://example.com.';
    }
  }
  return errors;
}

/** What the API is sent. Only for a form without errors. */
export function peopleBody({ performers, sponsors }: PeopleForm) {
  const entry = ({ id, name, role, picture }: PersonForm) => ({ id, name: name.trim(), role: role.trim() || null, pictureId: picture?.id ?? null });
  return {
    performers: performers.filter(isSomebody).map(entry),
    sponsors: sponsors.filter(isSomebody).map((one) => ({ ...entry(one), link: one.link.trim() ? addressOf(one.link) : null })),
  };
}
export type PeopleBody = ReturnType<typeof peopleBody>;

export const changePerson = (people: PeopleForm, kind: PeopleKind, key: string, part: Partial<PersonForm>): PeopleForm => ({ ...people, [kind]: people[kind].map((one) => (one.key === key ? { ...one, ...part } : one)) });

export const withoutPerson = (people: PeopleForm, kind: PeopleKind, key: string): PeopleForm => ({ ...people, [kind]: people[kind].filter((one) => one.key !== key) });

export const putPersonBack = (people: PeopleForm, kind: PeopleKind, person: PersonForm, place: number): PeopleForm => ({ ...people, [kind]: people[kind].toSpliced(place, 0, person) });

export function movePerson(people: PeopleForm, kind: PeopleKind, key: string, by: -1 | 1): PeopleForm {
  const from = people[kind].findIndex((one) => one.key === key);
  const to = from + by;
  const person = people[kind][from];
  return person && to >= 0 && to < people[kind].length ? { ...people, [kind]: people[kind].toSpliced(from, 1).toSpliced(to, 0, person) } : people;
}

/** For whoever it was sent. They may have moved since, or be gone. */
export const withPicture = (people: PeopleForm, key: string, picture: Picture): PeopleForm => changePerson(changePerson(people, 'performers', key, { picture }), 'sponsors', key, { picture });
