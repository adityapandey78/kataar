import {
  type EventPeople,
  isWebAddress,
  type Json,
  MAX_PERFORMERS,
  MAX_SPONSORS,
  type Picture,
} from '@kataar/shared';
import { PEOPLE_LIST } from '@/modules/shows/constants/form';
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

export const NOBODY: PeopleForm = { [PEOPLE_LIST.PERFORMERS]: [], [PEOPLE_LIST.SPONSORS]: [] };

let made = 0;
export const newPerson = (): PersonForm => ({
  key: `new-${++made}`,
  name: '',
  role: '',
  link: '',
  picture: null,
});

export const peopleFrom = ({ performers, sponsors }: Json<EventPeople>): PeopleForm => {
  const typed = ({
    id,
    name,
    role,
    picture,
    link = null,
  }: Json<EventPeople>['performers'][number] & { link?: string | null }): PersonForm => ({
    key: id,
    id,
    name,
    role: role ?? '',
    link: link ?? '',
    picture,
  });
  return {
    [PEOPLE_LIST.PERFORMERS]: performers.map(typed),
    [PEOPLE_LIST.SPONSORS]: sponsors.map(typed),
  };
};

/** Somebody pressed "Add" and left the fields empty. That is no mistake, and nothing to send. */
const isSomebody = ({ name, role, link, picture }: PersonForm) =>
  Boolean(name.trim() || role.trim() || link.trim() || picture);

/** People type "chai.example", as they say it. */
const addressOf = (typed: string): string => {
  const link = typed.trim();
  return link.includes('://') ? link : `https://${link}`;
};

const MOST = [
  ['performers', MAX_PERFORMERS],
  ['sponsors', MAX_SPONSORS],
] as const;

export const peopleErrors = (people: PeopleForm): Errors => {
  const errors: Errors = {};
  for (const [kind, most] of MOST) {
    const names = new Set<string>();
    for (const [place, { key, name, link }] of people[kind].filter(isSomebody).entries()) {
      const called = name.trim().toLowerCase();
      if (!called) {
        errors[`person:${key}`] = 'Type the name, or remove it.';
      } else if (names.has(called)) {
        errors[`person:${key}`] = 'Two fields say the same name.';
      }
      // The button to add one is gone by then, but "Undo" can bring back somebody whose place was taken
      else if (place >= most) {
        errors[`person:${key}`] = `Only ${most} names fit. Remove one.`;
      }
      names.add(called);
      if (link.trim() && !isWebAddress(addressOf(link))) {
        errors[`link:${key}`] = 'Use a whole address, such as https://example.com.';
      }
    }
  }
  return errors;
};

/** What the API is sent. Only for a form without errors. */
export const peopleBody = ({ performers, sponsors }: PeopleForm) => {
  const entry = ({ id, name, role, picture }: PersonForm) => ({
    id,
    name: name.trim(),
    role: role.trim() || null,
    pictureId: picture?.id ?? null,
  });
  return {
    performers: performers.filter(isSomebody).map(entry),
    sponsors: sponsors
      .filter(isSomebody)
      .map((one) => ({ ...entry(one), link: one.link.trim() ? addressOf(one.link) : null })),
  };
};
export type PeopleBody = ReturnType<typeof peopleBody>;

/** Whether two forms name the same people in the same way. Ids do not count: somebody new has none until the answer comes. */
export const samePeople = (one: PeopleForm, other: PeopleForm): boolean => {
  const said = (people: PeopleForm) =>
    JSON.stringify(peopleBody(people), (key, value: unknown) => (key === 'id' ? undefined : value));
  return said(one) === said(other);
};

export const changePerson = (
  people: PeopleForm,
  kind: PeopleKind,
  key: string,
  part: Partial<PersonForm>,
): PeopleForm => ({
  ...people,
  [kind]: people[kind].map((one) => (one.key === key ? { ...one, ...part } : one)),
});

export const withoutPerson = (people: PeopleForm, kind: PeopleKind, key: string): PeopleForm => ({
  ...people,
  [kind]: people[kind].filter((one) => one.key !== key),
});

export const putPersonBack = (
  people: PeopleForm,
  kind: PeopleKind,
  person: PersonForm,
  place: number,
): PeopleForm => ({ ...people, [kind]: people[kind].toSpliced(place, 0, person) });

export const movePerson = (
  people: PeopleForm,
  kind: PeopleKind,
  key: string,
  by: -1 | 1,
): PeopleForm => {
  const from = people[kind].findIndex((one) => one.key === key);
  const to = from + by;
  const person = people[kind][from];
  return person && to >= 0 && to < people[kind].length
    ? { ...people, [kind]: people[kind].toSpliced(from, 1).toSpliced(to, 0, person) }
    : people;
};

/** For whoever it was sent. They may have moved since, or be gone. */
export const withPicture = (people: PeopleForm, key: string, picture: Picture): PeopleForm =>
  changePerson(
    changePerson(people, PEOPLE_LIST.PERFORMERS, key, { picture }),
    PEOPLE_LIST.SPONSORS,
    key,
    { picture },
  );
