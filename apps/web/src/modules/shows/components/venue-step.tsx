'use client';
import { type ReactNode, useState } from 'react';
import { SearchField } from '@/common/components/field';
import { Strokes } from '@/common/components/strokes';
import { Waiting } from '@/common/components/waiting';
import { plural } from '@/common/helpers/format';
import { matching } from '@/common/helpers/listbox';
import type { Venue } from '@/modules/shows/services/shows-api';

/** From here on, reading the list takes longer than typing a name. */
const MANY = 6;
const NAMED = 3;

interface Props {
  /** Undefined while they load. */
  venues: Venue[] | undefined;
  loadError: string | null;
  onRetry(): unknown;
  chosen: string | null;
  error: string | undefined;
  onChoose(venueId: string): void;
  onAdd(): void;
  /** The form for a new venue. While it is open it stands in place of the list. */
  adding: ReactNode;
}

export const VenueStep = ({
  venues,
  loadError,
  onRetry,
  chosen,
  error,
  onChoose,
  onAdd,
  adding,
}: Props) => {
  const [typed, setTyped] = useState('');
  const found = new Set(
    matching(
      (venues ?? []).map(({ id, name, city }) => ({ value: id, label: name, note: city ?? '' })),
      typed,
    ).map(({ value }) => value),
  );
  const problem = error && (
    <p id="venue-error" className="font-medium text-alert">
      {error}
    </p>
  );
  if (adding) {
    return (
      <div className="grid gap-6">
        {loadError && <Waiting what="your venues" error={loadError} onRetry={onRetry} />}
        {adding}
        {problem}
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      {(loadError || !venues) && (
        <Waiting what="your venues" error={loadError} onRetry={onRetry} lead>
          <VenuesBlank />
        </Waiting>
      )}
      {venues && venues.length > MANY && (
        <SearchField
          label="Find a venue"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onClear={() => setTyped('')}
        />
      )}
      {venues && venues.length > 0 && (
        <fieldset aria-label="Your venues" aria-describedby={error ? 'venue-error' : undefined}>
          <ul className="grid gap-2">
            {venues
              .filter(({ id }) => found.has(id))
              .map((venue) => (
                <li key={venue.id}>
                  <label className="option-card flex-wrap" htmlFor={`venue-${venue.id}`}>
                    <input
                      id={`venue-${venue.id}`}
                      type="radio"
                      name="venue"
                      checked={chosen === venue.id}
                      onChange={() => onChoose(venue.id)}
                      data-wrong={error ? true : undefined}
                    />
                    <strong className="min-w-0 grow basis-40 text-[1.125rem] break-words">
                      {venue.name}
                    </strong>
                    <span className="figures">{plural(venue.capacity, 'place')}</span>
                    <span className="-mt-3 basis-full pl-[2.125rem] break-words text-mute">
                      {[venue.city, sectionNames(venue)].filter(Boolean).join('. ')}
                    </span>
                  </label>
                </li>
              ))}
          </ul>
          {found.size === 0 && (
            <p className="py-3 text-mute">
              No venue matches &apos;{typed.trim()}&apos;. You can add a new one below.
            </p>
          )}
        </fieldset>
      )}
      {problem}
      <button type="button" className="option-card font-bold" onClick={onAdd}>
        <span aria-hidden className="text-2xl leading-none">
          +
        </span>
        Add a new venue
      </button>
    </div>
  );
};

const VenuesBlank = () => (
  <div className="grid gap-2">
    {['14ch', '20ch', '11ch'].map((name) => (
      <div key={name} className="option-card flex-wrap">
        <strong className="grow basis-40 text-[1.125rem]">
          <Strokes w={name} />
        </strong>
        <span className="-mt-3 basis-full pl-[2.125rem] text-mute">
          <Strokes w="24ch" />
        </span>
      </div>
    ))}
  </div>
);

/** The first three by name, the rest by number. */
const sectionNames = ({ sections }: Venue): string => {
  const names = sections.slice(0, NAMED).map(({ name }) => name);
  const more = sections.length - names.length;
  return names.join(', ') + (more > 0 ? ` and ${more} more` : '');
};
