import { describe, expect, it } from 'vitest';
import { type EventPeople, type Json, MAX_PERFORMERS, MAX_SPONSORS } from '@kataar/shared';
import {
  movePerson,
  createPerson,
  NO_PEOPLE,
  toPeopleBody,
  validatePeople,
  toPeopleForm,
  restorePerson,
  arePeopleEqual,
  removePerson,
  setPersonPicture,
} from '@/modules/shows/helpers/people-form';
import type { PeopleForm, PersonForm } from '@/modules/shows/types/helpers';

const PICTURE = { id: 'p1', width: 600, height: 800, sizes: [], shareUrl: '' };
const person = (name: string, more: Partial<PersonForm> = {}): PersonForm => ({
  ...createPerson(),
  key: name,
  name,
  ...more,
});
const people = (performers: PersonForm[], sponsors: PersonForm[] = []): PeopleForm => ({
  performers,
  sponsors,
});
const names = ({ performers }: PeopleForm) => performers.map(({ name }) => name);

describe("what is sent of an event's people", () => {
  const saved: Json<EventPeople> = {
    performers: [
      { id: 'a', name: 'Arjun Rao', role: 'Sitar', picture: PICTURE },
      { id: 'm', name: 'Meera', role: null, picture: null },
    ],
    sponsors: [
      {
        id: 's',
        name: 'Chai Point & Sons',
        role: null,
        picture: null,
        link: 'https://chai.example',
      },
    ],
  };

  it('is what was saved, with the ids, when nobody changes anything', () => {
    expect(toPeopleBody(toPeopleForm(saved))).toEqual({
      performers: [
        { id: 'a', name: 'Arjun Rao', role: 'Sitar', pictureId: 'p1' },
        { id: 'm', name: 'Meera', role: null, pictureId: null },
      ],
      sponsors: [
        {
          id: 's',
          name: 'Chai Point & Sons',
          role: null,
          pictureId: null,
          link: 'https://chai.example',
        },
      ],
    });
  });

  it('has no id for somebody new, no spaces around the words, and nothing of a field that stayed empty', () => {
    expect(
      toPeopleBody(
        people(
          [person(' Tara ', { role: ' ' }), createPerson()],
          [person('Tea', { link: ' chai.example/tea ' })],
        ),
      ),
    ).toEqual({
      performers: [{ id: undefined, name: 'Tara', role: null, pictureId: null }],
      sponsors: [
        {
          id: undefined,
          name: 'Tea',
          role: null,
          pictureId: null,
          link: 'https://chai.example/tea',
        },
      ],
    });
  });
});

describe('what is wrong with the people of an event', () => {
  it('finds nothing wrong with nobody, with an empty field, and with one name in both lists', () => {
    expect(validatePeople(NO_PEOPLE)).toEqual({});
    expect(validatePeople(people([createPerson(), person('Meera')], [person('Meera')]))).toEqual(
      {},
    );
  });

  it('says it under the second field with the same name, under one without a name, and under a link that leads nowhere', () => {
    const errors = validatePeople(
      people(
        [
          person('Meera'),
          { ...person(' MEERA '), key: 'again' },
          { ...person(''), key: 'nameless', picture: PICTURE },
        ],
        ['http://chai.example', 'chai', 'me@chai.example'].map((link) => person(link, { link })),
      ),
    );
    expect(errors).toEqual({
      'person:again': 'Two fields say the same name.',
      'person:nameless': 'Type the name, or remove it.',
      'link:http://chai.example': expect.stringContaining('https://'),
      'link:chai': expect.stringContaining('https://'),
      'link:me@chai.example': expect.stringContaining('https://'),
    });
  });
});

describe('more names than fit, which only "Undo" can bring', () => {
  const many = (kind: string, length: number) =>
    Array.from({ length }, (_, i) => person(`${kind} ${i + 1}`));

  it('are wrong from the first one that is too much, and empty fields do not count', () => {
    expect(
      validatePeople(
        people([...many('P', MAX_PERFORMERS), createPerson()], many('S', MAX_SPONSORS)),
      ),
    ).toEqual({});
    expect(
      validatePeople(people(many('P', MAX_PERFORMERS + 2), many('S', MAX_SPONSORS + 1))),
    ).toEqual({
      [`person:P ${MAX_PERFORMERS + 1}`]: 'Only 30 names fit. Remove one.',
      [`person:P ${MAX_PERFORMERS + 2}`]: 'Only 30 names fit. Remove one.',
      [`person:S ${MAX_SPONSORS + 1}`]: 'Only 12 names fit. Remove one.',
    });
  });
});

describe('whether two lists of people are the same', () => {
  const bill = people(
    [person('Meera', { id: 'm', role: 'Sitar' }), person('Tara')],
    [person('Tea', { link: 'https://chai.example' })],
  );

  it('does not mind ids, spaces and empty fields', () => {
    const typed = people(
      [person(' Meera', { role: 'Sitar ' }), person('Tara', { id: 't' }), createPerson()],
      [person('Tea', { link: 'chai.example' })],
    );
    expect(arePeopleEqual(bill, typed)).toBe(true);
  });

  it.each([
    ['another order', people([...bill.performers].toReversed(), bill.sponsors)],
    ['another role', people([person('Meera', { role: 'Tabla' }), person('Tara')], bill.sponsors)],
    [
      'another picture',
      people([person('Meera', { role: 'Sitar', picture: PICTURE }), person('Tara')], bill.sponsors),
    ],
    ['another link', people(bill.performers, [person('Tea')])],
    ['one fewer', people(bill.performers.slice(1), bill.sponsors)],
  ])('minds %s', (_what, other) => expect(arePeopleEqual(bill, other)).toBe(false));
});

describe('the order of the bill', () => {
  const bill = people([person('A'), person('B'), person('C')]);

  it('is changed one place at a time, and stays within the list', () => {
    expect(names(movePerson(bill, 'performers', 'C', -1))).toEqual(['A', 'C', 'B']);
    expect(names(movePerson(bill, 'performers', 'A', 1))).toEqual(['B', 'A', 'C']);
    expect(names(movePerson(bill, 'performers', 'A', -1))).toEqual(['A', 'B', 'C']);
    expect(names(movePerson(bill, 'performers', 'C', 1))).toEqual(['A', 'B', 'C']);
  });

  it('is the same again after somebody was removed and put back, whatever was typed since', () => {
    const without = removePerson(bill, 'performers', 'B');
    expect(names(without)).toEqual(['A', 'C']);
    const typed = {
      ...without,
      performers: without.performers.map((one) =>
        one.name === 'C' ? { ...one, name: 'Cara' } : one,
      ),
    };
    expect(names(restorePerson(typed, 'performers', bill.performers[1]!, 1))).toEqual([
      'A',
      'B',
      'Cara',
    ]);
  });

  it('has a picture for the one it was sent for, wherever they stand by now, and for nobody once they are gone', () => {
    const { performers, sponsors } = setPersonPicture(
      movePerson(people(bill.performers, [person('S')]), 'performers', 'C', -1),
      'C',
      PICTURE,
    );
    expect([...performers, ...sponsors].map(({ picture }) => picture)).toEqual([
      null,
      PICTURE,
      null,
      null,
    ]);
    expect(setPersonPicture(bill, 'gone', PICTURE)).toEqual(bill);
  });
});
