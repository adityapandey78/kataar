'use client';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  MAX_PERFORMER_NAME,
  MAX_PERFORMER_ROLE,
  MAX_PERFORMERS,
  MAX_SPONSORS,
  MAX_WEB_ADDRESS,
} from '@kataar/shared';
import { Field } from '@/common/components/field';
import { Back, Trash } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import type { FileUpload } from '@/common/hooks/use-file-upload';
import { PosterField } from '@/modules/shows/components/poster-field';
import { PEOPLE_LIST } from '@/modules/shows/constants/form';
import type { Errors } from '@/modules/shows/helpers/event-form';
import {
  changePerson,
  movePerson,
  newPerson,
  type PeopleForm,
  type PeopleKind,
  type PersonForm,
  putPersonBack,
  withoutPerson,
} from '@/modules/shows/helpers/people-form';
import { personRemoved } from '@/modules/shows/helpers/says';
import type { PictureUploads } from '@/modules/shows/hooks/use-picture-upload';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';

const LISTS = {
  performers: {
    title: 'Who is on stage?',
    hint: 'Optional. One name in each field, spelled as fans would search for it. The first one stands first.',
    one: 'performer',
    roleLabel: 'What they do, optional',
    roleHint: 'Such as sitar, or host.',
    most: MAX_PERFORMERS,
  },
  sponsors: {
    title: 'Who supports it?',
    hint: 'Optional. Sponsors stand at the end of the page, small.',
    one: 'sponsor',
    roleLabel: 'What they are, optional',
    roleHint: 'Such as tea partner.',
    most: MAX_SPONSORS,
  },
} as const;

interface Props {
  people: PeopleForm;
  /** By the key of an entry. */
  pictures: PictureUploads;
  errors: Errors;
  /** Takes a function, because "Undo" comes back to what was typed meanwhile. */
  onChange(change: (now: PeopleForm) => PeopleForm): void;
  leaveField?(field: string): void;
}

/** Who is on stage, in the order of the bill, and who pays for it. */
export const PeopleFields = (props: Props) => {
  const { performers, sponsors } = props.people;
  return (
    <>
      <PeopleList kind={PEOPLE_LIST.PERFORMERS} {...props} />
      <PeopleList kind={PEOPLE_LIST.SPONSORS} {...props} />
      {performers.length + sponsors.length > 0 && (
        <p className="text-[0.9375rem] leading-snug">
          Add only names and pictures you have permission to use, from the person or whoever speaks
          for them.
          {/* Nobody else can have sent one */}
          {performers.some(({ id }) => id) &&
            ' A performer who is removed takes their greeting along.'}
        </p>
      )}
    </>
  );
};

const PeopleList = ({
  kind,
  people,
  pictures,
  errors,
  onChange,
  leaveField,
}: Props & { kind: PeopleKind }) => {
  const { title, hint, one, most } = LISTS[kind];
  const list = people[kind];
  const entries = useRef<HTMLUListElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const offerUndo = useUndoOffer();
  /** Only for whoever cannot see it. */
  const [moved, setMoved] = useState('');

  const move = (person: PersonForm, place: number, by: -1 | 1) => {
    const to = place + by;
    if (to < 0 || to >= list.length) {
      return;
    }
    onChange((now) => movePerson(now, kind, person.key, by));
    setMoved(`${calledOr(person, `${one} ${place + 1}`)}: ${to + 1} of ${list.length}`);
  };
  const remove = (person: PersonForm, place: number) => {
    pictures.of(person.key).stop();
    flushSync(() => onChange((now) => withoutPerson(now, kind, person.key)));
    // The button pressed went away with its entry
    add.current?.focus();
    offerUndo(
      personRemoved(one, person.name, place + 1, () =>
        onChange((now) => putPersonBack(now, kind, person, place)),
      ),
    );
  };
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">{title}</legend>
      <p className="text-[0.9375rem] leading-snug text-mute">{hint}</p>
      <ul ref={entries} className="mt-4 grid gap-6 empty:hidden">
        {list.map((person, place) => (
          <Person
            key={person.key}
            kind={kind}
            person={person}
            called={calledOr(person, `${one} ${place + 1}`)}
            place={place}
            isLast={place === list.length - 1}
            upload={pictures.of(person.key)}
            errors={errors}
            onChange={(part) => onChange((now) => changePerson(now, kind, person.key, part))}
            onMove={(by) => move(person, place, by)}
            onRemove={() => remove(person, place)}
            leaveField={leaveField}
          />
        ))}
      </ul>
      <output className="sr-only">{moved}</output>
      {list.length < most ? (
        <TextButton
          ref={add}
          onClick={() => {
            flushSync(() => onChange((now) => ({ ...now, [kind]: [...now[kind], newPerson()] })));
            entries.current?.querySelector<HTMLElement>(':scope > li:last-child input')?.focus();
          }}
        >
          Add a {one}
        </TextButton>
      ) : (
        <p className="mt-3 text-mute">{most} at most.</p>
      )}
    </fieldset>
  );
};

const calledOr = ({ name }: PersonForm, number: string) => name.trim() || number;

interface PersonProps extends Pick<Props, 'errors' | 'leaveField'> {
  kind: PeopleKind;
  person: PersonForm;
  /** The name, or a number until there is one. */
  called: string;
  place: number;
  isLast: boolean;
  upload: FileUpload;
  onChange(part: Partial<PersonForm>): void;
  onMove(by: -1 | 1): void;
  onRemove(): void;
}

const Person = ({
  kind,
  person: { key, name, role, link, picture },
  called,
  place,
  isLast,
  upload,
  errors,
  onChange,
  onMove,
  onRemove,
  leaveField,
}: PersonProps) => {
  const { one, roleLabel, roleHint } = LISTS[kind];
  return (
    <li>
      <fieldset aria-label={called} className="min-w-0 border-l-4 border-line pl-4 sm:pl-6">
        <p className="figures mb-1 font-bold first-letter:uppercase">
          {one} {place + 1}
        </p>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field
            label="Name"
            value={name}
            maxLength={MAX_PERFORMER_NAME}
            autoComplete="off"
            error={errors[`person:${key}`]}
            onChange={({ target }) => onChange({ name: target.value })}
            onBlur={() => leaveField?.(`person:${key}`)}
          />
          <Field
            label={roleLabel}
            hint={roleHint}
            value={role}
            maxLength={MAX_PERFORMER_ROLE}
            autoComplete="off"
            onChange={({ target }) => onChange({ role: target.value })}
          />
        </div>
        {kind === PEOPLE_LIST.SPONSORS && (
          <div className="mt-4">
            <Field
              label="Their page, optional"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={link}
              maxLength={MAX_WEB_ADDRESS}
              autoComplete="off"
              error={errors[`link:${key}`]}
              onChange={({ target }) => onChange({ link: target.value })}
              onBlur={() => leaveField?.(`link:${key}`)}
            />
          </div>
        )}
        <div className="mt-4">
          <PosterField
            label="Picture, optional"
            hint="JPEG, PNG or WebP, up to 10 MB."
            seed={key}
            picture={picture}
            upload={upload}
            onTakeAway={() => onChange({ picture: null })}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4">
          {/* Not switched off at the ends: the keyboard would lose its place there */}
          <Move
            label={`Move ${called} up`}
            off={place === 0}
            turn="rotate-90"
            onClick={() => onMove(-1)}
          />
          <Move
            label={`Move ${called} down`}
            off={isLast}
            turn="-rotate-90"
            onClick={() => onMove(1)}
          />
          <TextButton aria-label={`Remove ${called}`} onClick={onRemove}>
            <Trash />
            Remove
          </TextButton>
        </div>
      </fieldset>
    </li>
  );
};

const Move = ({
  label,
  off,
  turn,
  onClick,
}: {
  label: string;
  off: boolean;
  turn: string;
  onClick(): void;
}) => (
  <TextButton
    aria-label={label}
    data-name=""
    aria-disabled={off || undefined}
    className={`min-w-11 justify-center ${off ? 'text-faint' : ''}`}
    onClick={onClick}
  >
    <Back className={turn} />
  </TextButton>
);
