'use client';
import { useState } from 'react';
import { BlankText } from '@/common/components/blank-text';
import { SearchField } from '@/common/components/field';
import { LoadingOrError } from '@/common/components/waiting';
import { plural } from '@/common/helpers/format';
import { findMatches } from '@/common/helpers/option-search';
import type { VenueStepProps } from '@/modules/shows/types/components';
import type { Venue } from '@/modules/shows/types/services';

/** From here on, reading the list takes longer than typing a name. */
const MAX_WITHOUT_SEARCH = 6;
const MAX_NAMED_SECTIONS = 3;

export const VenueStep = ({
  venues,
  loadError,
  onRetry,
  chosenVenueId,
  error,
  onChoose,
  onAdd,
  newVenueForm,
}: VenueStepProps) => {
  const [searchText, setSearchText] = useState('');
  const matchingIds = new Set(
    findMatches(
      (venues ?? []).map(({ id, name, city }) => ({ value: id, label: name, note: city ?? '' })),
      searchText,
    ).map(({ value }) => value),
  );
  const errorText = error && (
    <p id="venue-error" className="font-medium text-alert">
      {error}
    </p>
  );
  if (newVenueForm) {
    return (
      <div className="grid gap-6">
        {loadError && <LoadingOrError what="your venues" error={loadError} onRetry={onRetry} />}
        {newVenueForm}
        {errorText}
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      {(loadError || !venues) && (
        <LoadingOrError what="your venues" error={loadError} onRetry={onRetry} isMain>
          <BlankVenues />
        </LoadingOrError>
      )}
      {venues && venues.length > MAX_WITHOUT_SEARCH && (
        <SearchField
          label="Find a venue"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          onClear={() => setSearchText('')}
        />
      )}
      {venues && venues.length > 0 && (
        <fieldset aria-label="Your venues" aria-describedby={error ? 'venue-error' : undefined}>
          <ul className="grid gap-2">
            {venues
              .filter(({ id }) => matchingIds.has(id))
              .map((venue) => (
                <VenueOption
                  key={venue.id}
                  venue={venue}
                  isChosen={chosenVenueId === venue.id}
                  isWrong={Boolean(error)}
                  onChoose={() => onChoose(venue.id)}
                />
              ))}
          </ul>
          {matchingIds.size === 0 && (
            <p className="py-3 text-mute">
              No venue matches &apos;{searchText.trim()}&apos;. You can add a new one below.
            </p>
          )}
        </fieldset>
      )}
      {errorText}
      <button type="button" className="option-card font-bold" onClick={onAdd}>
        <span aria-hidden className="text-2xl leading-none">
          +
        </span>
        Add a new venue
      </button>
    </div>
  );
};

const VenueOption = ({
  venue,
  isChosen,
  isWrong,
  onChoose,
}: {
  venue: Venue;
  isChosen: boolean;
  isWrong: boolean;
  onChoose(): void;
}) => {
  const id = `venue-${venue.id}`;
  return (
    <li>
      <label className="option-card flex-wrap" htmlFor={id}>
        <input
          id={id}
          type="radio"
          name="venue"
          checked={isChosen}
          onChange={onChoose}
          data-wrong={isWrong || undefined}
        />
        <strong className="min-w-0 grow basis-40 text-[1.125rem] break-words">{venue.name}</strong>
        <span className="figures">{plural(venue.capacity, 'place')}</span>
        <span className="-mt-3 basis-full pl-[2.125rem] break-words text-mute">
          {[venue.city, sectionsText(venue)].filter(Boolean).join('. ')}
        </span>
      </label>
    </li>
  );
};

const BlankVenues = () => (
  <div className="grid gap-2">
    {['14ch', '20ch', '11ch'].map((name) => (
      <div key={name} className="option-card flex-wrap">
        <strong className="grow basis-40 text-[1.125rem]">
          <BlankText width={name} />
        </strong>
        <span className="-mt-3 basis-full pl-[2.125rem] text-mute">
          <BlankText width="24ch" />
        </span>
      </div>
    ))}
  </div>
);

const sectionsText = ({ sections }: Venue): string => {
  const names = sections.slice(0, MAX_NAMED_SECTIONS).map(({ name }) => name);
  const more = sections.length - names.length;
  return names.join(', ') + (more > 0 ? ` and ${more} more` : '');
};
