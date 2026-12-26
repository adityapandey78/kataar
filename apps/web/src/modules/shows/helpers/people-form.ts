import {
  type EventPeople,
  isWebAddress,
  type Json,
  MAX_PERFORMERS,
  MAX_SPONSORS,
  type Picture,
} from '@kataar/shared';
import { PEOPLE_LIST } from '@/modules/shows/constants/form';
import type { Errors, PeopleForm, PeopleKind, PersonForm } from '@/modules/shows/types/helpers';

export const NO_PEOPLE: PeopleForm = { [PEOPLE_LIST.PERFORMERS]: [], [PEOPLE_LIST.SPONSORS]: [] };

let lastNewKey = 0;
export const createPerson = (): PersonForm => ({
  key: `new-${++lastNewKey}`,
  name: '',
  role: '',
  link: '',
  picture: null,
});

export const toPeopleForm = ({ performers, sponsors }: Json<EventPeople>): PeopleForm => {
  const toPersonForm = ({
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
    [PEOPLE_LIST.PERFORMERS]: performers.map(toPersonForm),
    [PEOPLE_LIST.SPONSORS]: sponsors.map(toPersonForm),
  };
};

/** Somebody pressed "Add" and left the fields empty. That is no mistake, and nothing to send. */
const isFilledIn = ({ name, role, link, picture }: PersonForm) =>
  Boolean(name.trim() || role.trim() || link.trim() || picture);

/** People type "chai.example", as they say it. */
const toWebAddress = (typed: string): string => {
  const link = typed.trim();
  return link.includes('://') ? link : `https://${link}`;
};

const MAX_NAMES = [
  [PEOPLE_LIST.PERFORMERS, MAX_PERFORMERS],
  [PEOPLE_LIST.SPONSORS, MAX_SPONSORS],
] as const;

export const validatePeople = (people: PeopleForm): Errors => {
  const errors: Errors = {};
  for (const [kind, maxNames] of MAX_NAMES) {
    const names = new Set<string>();
    for (const [index, { key, name, link }] of people[kind].filter(isFilledIn).entries()) {
      const normalizedName = name.trim().toLowerCase();
      if (!normalizedName) {
        errors[`person:${key}`] = 'Type the name, or remove it.';
      } else if (names.has(normalizedName)) {
        errors[`person:${key}`] = 'Two fields say the same name.';
      } else if (index >= maxNames) {
        // The button to add one is gone by then, but "Undo" can bring back somebody whose place was taken
        errors[`person:${key}`] = `Only ${maxNames} names fit. Remove one.`;
      }
      names.add(normalizedName);
      if (link.trim() && !isWebAddress(toWebAddress(link))) {
        errors[`link:${key}`] = 'Use a whole address, such as https://example.com.';
      }
    }
  }
  return errors;
};

/** Only for a form without errors. */
export const toPeopleBody = ({ performers, sponsors }: PeopleForm) => {
  const toEntry = ({ id, name, role, picture }: PersonForm) => ({
    id,
    name: name.trim(),
    role: role.trim() || null,
    pictureId: picture?.id ?? null,
  });
  return {
    performers: performers.filter(isFilledIn).map(toEntry),
    sponsors: sponsors.filter(isFilledIn).map((sponsor) => ({
      ...toEntry(sponsor),
      link: sponsor.link.trim() ? toWebAddress(sponsor.link) : null,
    })),
  };
};
export type PeopleBody = ReturnType<typeof toPeopleBody>;

/** Whether two forms name the same people in the same way. Ids do not count: somebody new has none until the answer comes. */
export const arePeopleEqual = (people: PeopleForm, others: PeopleForm): boolean => {
  const serialize = (form: PeopleForm) =>
    JSON.stringify(toPeopleBody(form), (key, value: unknown) => (key === 'id' ? undefined : value));
  return serialize(people) === serialize(others);
};

export const changePerson = (
  people: PeopleForm,
  kind: PeopleKind,
  key: string,
  part: Partial<PersonForm>,
): PeopleForm => ({
  ...people,
  [kind]: people[kind].map((person) => (person.key === key ? { ...person, ...part } : person)),
});

export const removePerson = (people: PeopleForm, kind: PeopleKind, key: string): PeopleForm => ({
  ...people,
  [kind]: people[kind].filter((person) => person.key !== key),
});

export const restorePerson = (
  people: PeopleForm,
  kind: PeopleKind,
  person: PersonForm,
  index: number,
): PeopleForm => ({ ...people, [kind]: people[kind].toSpliced(index, 0, person) });

export const movePerson = (
  people: PeopleForm,
  kind: PeopleKind,
  key: string,
  by: -1 | 1,
): PeopleForm => {
  const list = people[kind];
  const from = list.findIndex((person) => person.key === key);
  const to = from + by;
  const person = list[from];
  if (!person || to < 0 || to >= list.length) {
    return people;
  }
  return { ...people, [kind]: list.toSpliced(from, 1).toSpliced(to, 0, person) };
};

/** Looks in both lists. The person may have moved while the picture was on its way, or be gone. */
export const setPersonPicture = (people: PeopleForm, key: string, picture: Picture): PeopleForm =>
  changePerson(
    changePerson(people, PEOPLE_LIST.PERFORMERS, key, { picture }),
    PEOPLE_LIST.SPONSORS,
    key,
    { picture },
  );
