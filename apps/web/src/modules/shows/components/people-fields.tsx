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
import { PosterField } from '@/modules/shows/components/poster-field';
import { PEOPLE_LIST } from '@/modules/shows/constants/form';
import { personRemoved } from '@/modules/shows/helpers/form-undo-messages';
import {
  changePerson,
  createPerson,
  movePerson,
  removePerson,
  restorePerson,
} from '@/modules/shows/helpers/people-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import type { PeopleFieldsProps, PersonFieldsProps } from '@/modules/shows/types/components';
import type { PeopleKind, PersonForm } from '@/modules/shows/types/helpers';

const LIST_TEXTS = {
  performers: {
    title: 'Who is on stage?',
    hint: 'Optional. One name in each field, spelled as fans would search for it. The first one stands first.',
    personWord: 'performer',
    roleLabel: 'What they do, optional',
    roleHint: 'Such as sitar, or host.',
    max: MAX_PERFORMERS,
  },
  sponsors: {
    title: 'Who supports it?',
    hint: 'Optional. Sponsors stand at the end of the page, small.',
    personWord: 'sponsor',
    roleLabel: 'What they are, optional',
    roleHint: 'Such as tea partner.',
    max: MAX_SPONSORS,
  },
} as const;

export const PeopleFields = (props: PeopleFieldsProps) => {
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
}: PeopleFieldsProps & { kind: PeopleKind }) => {
  const { title, hint, personWord, max } = LIST_TEXTS[kind];
  const list = people[kind];
  const listRef = useRef<HTMLUListElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const offerUndo = useUndoOffer();
  const [moveAnnouncement, setMoveAnnouncement] = useState('');
  const labelOf = ({ name }: PersonForm, index: number) =>
    name.trim() || `${personWord} ${index + 1}`;

  const add = () => {
    flushSync(() =>
      onChange((current) => ({ ...current, [kind]: [...current[kind], createPerson()] })),
    );
    listRef.current?.querySelector<HTMLElement>(':scope > li:last-child input')?.focus();
  };
  const move = (person: PersonForm, index: number, by: -1 | 1) => {
    const newIndex = index + by;
    if (newIndex < 0 || newIndex >= list.length) {
      return;
    }
    onChange((current) => movePerson(current, kind, person.key, by));
    setMoveAnnouncement(`${labelOf(person, index)}: ${newIndex + 1} of ${list.length}`);
  };
  const remove = (person: PersonForm, index: number) => {
    pictures.of(person.key).stop();
    flushSync(() => onChange((current) => removePerson(current, kind, person.key)));
    // The button pressed went away with its entry
    addButtonRef.current?.focus();
    offerUndo(
      personRemoved(personWord, person.name, index + 1, () =>
        onChange((current) => restorePerson(current, kind, person, index)),
      ),
    );
  };
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold">{title}</legend>
      <p className="text-[0.9375rem] leading-snug text-mute">{hint}</p>
      <ul ref={listRef} className="mt-4 grid gap-6 empty:hidden">
        {list.map((person, index) => (
          <PersonFields
            key={person.key}
            kind={kind}
            person={person}
            personLabel={labelOf(person, index)}
            index={index}
            isLast={index === list.length - 1}
            upload={pictures.of(person.key)}
            errors={errors}
            onChange={(part) =>
              onChange((current) => changePerson(current, kind, person.key, part))
            }
            onMove={(by) => move(person, index, by)}
            onRemove={() => remove(person, index)}
            leaveField={leaveField}
          />
        ))}
      </ul>
      <output className="sr-only">{moveAnnouncement}</output>
      {list.length < max ? (
        <TextButton ref={addButtonRef} onClick={add}>
          Add a {personWord}
        </TextButton>
      ) : (
        <p className="mt-3 text-mute">{max} at most.</p>
      )}
    </fieldset>
  );
};

const PersonFields = (props: PersonFieldsProps) => {
  const { kind, person, personLabel, index, upload, errors, onChange, leaveField } = props;
  const { key, name, role, link, picture } = person;
  const { personWord, roleLabel, roleHint } = LIST_TEXTS[kind];
  return (
    <li>
      <fieldset aria-label={personLabel} className="min-w-0 border-l-4 border-line pl-4 sm:pl-6">
        <p className="figures mb-1 font-bold first-letter:uppercase">
          {personWord} {index + 1}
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
            onRemove={() => onChange({ picture: null })}
          />
        </div>
        <PersonButtons {...props} />
      </fieldset>
    </li>
  );
};

const PersonButtons = ({
  personLabel,
  index,
  isLast,
  onMove,
  onRemove,
}: Pick<PersonFieldsProps, 'personLabel' | 'index' | 'isLast' | 'onMove' | 'onRemove'>) => (
  <div className="mt-2 flex flex-wrap items-center gap-x-4">
    <MoveButton
      label={`Move ${personLabel} up`}
      isAtEnd={index === 0}
      iconClass="rotate-90"
      onClick={() => onMove(-1)}
    />
    <MoveButton
      label={`Move ${personLabel} down`}
      isAtEnd={isLast}
      iconClass="-rotate-90"
      onClick={() => onMove(1)}
    />
    <TextButton aria-label={`Remove ${personLabel}`} onClick={onRemove}>
      <Trash />
      Remove
    </TextButton>
  </div>
);

/** Not switched off at the ends: the keyboard would lose its place there. */
const MoveButton = ({
  label,
  isAtEnd,
  iconClass,
  onClick,
}: {
  label: string;
  isAtEnd: boolean;
  iconClass: string;
  onClick(): void;
}) => (
  <TextButton
    aria-label={label}
    data-name=""
    aria-disabled={isAtEnd || undefined}
    className={`min-w-11 justify-center ${isAtEnd ? 'text-faint' : ''}`}
    onClick={onClick}
  >
    <Back className={iconClass} />
  </TextButton>
);
