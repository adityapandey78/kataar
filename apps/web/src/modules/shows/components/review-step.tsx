import type { ReactNode } from 'react';
import { asBuyerPays, MAX_AGE } from '@kataar/shared';
import { Edit } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { TextButton } from '@/common/components/text-button';
import { WhenLines } from '@/common/components/when-lines';
import { ageInWords } from '@/common/helpers/age';
import { formatDayTime, formatMoney, formatPrice, plural } from '@/common/helpers/format';
import { languagesInWords } from '@/common/helpers/languages';
import { PeopleLines } from '@/modules/shows/components/people-lines';
import { VisitSaid } from '@/modules/shows/components/visit-said';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { batchesInWords, batchesToSend } from '@/modules/shows/helpers/batch-form';
import {
  type EventForm,
  eventKindOf,
  ifAllSell,
  limitWords,
  openingOf,
  placesOf,
  type Step,
  STEP,
  ticketTypes,
} from '@/modules/shows/helpers/event-form';
import { timesToSend } from '@/modules/shows/helpers/form-times';
import { peopleBody } from '@/modules/shows/helpers/people-form';
import { CURRENCY } from '@/modules/shows/helpers/price';
import { datesInWords, datesOf } from '@/modules/shows/helpers/series-form';
import { salesEndWords } from '@/modules/shows/helpers/times-words';
import { typeLabel } from '@/modules/shows/helpers/type-choice';
import { NOTHING_SAID, visitBody } from '@/modules/shows/helpers/visit-form';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Venue } from '@/modules/shows/services/shows-api';

const SECTIONS_NAMED = 4;

interface Props {
  form: EventForm;
  isPass: boolean;
  venue: Venue;
  seed: string;
  /** Said under the poster. */
  note: ReactNode;
  /** What its listing still misses. */
  check: ReactNode;
  onChange(step: Step): void;
}

export const ReviewStep = ({ form, isPass, venue, seed, note, check, onChange }: Props) => {
  const types = ticketTypes(form, venue);
  const dates = form.shape === TIMES_SHAPE.SERIES ? datesOf(form).length : 1;
  const places = plural(placesOf(types.flatMap(({ sections }) => sections)), 'place');
  const worth = ifAllSell(types) * dates;
  return (
    <div className="grid gap-9">
      <div className="lg:hidden">
        <Poster
          seed={seed}
          name={form.name.trim()}
          picture={form.poster}
          className="mb-4 aspect-[4/5] w-full max-w-72"
        />
        {note}
      </div>
      <Part title="Details" step={STEP.DETAILS} onChange={onChange}>
        <p className="display text-[2.25rem] !leading-none break-words">{form.name.trim()}</p>
        <p className="mt-3 text-lg">{typeLabel(form.type)}</p>
        <p className="figures text-lg">
          {form.shape === TIMES_SHAPE.SERIES ? (
            datesInWords(form)
          ) : (
            <WhenLines event={timesToSend(form, venue.timezone)} timezone={venue.timezone} night />
          )}
        </p>
        <p className="text-lg">
          {[
            ageInWords(wholeNumber(form.minAge, MAX_AGE)),
            form.languages.length > 0 && `In ${languagesInWords(form.languages)}`,
          ]
            .filter(Boolean)
            .join('. ')}
        </p>
        <p className="text-lg">{whereBought(form, isPass)}</p>
        {form.about.trim() && (
          <p className="mt-4 max-w-xl leading-relaxed break-words whitespace-pre-line text-mute">
            {form.about.trim()}
          </p>
        )}
        <PeopleLines {...peopleBody(form.people)} />
        <div className="mt-4">
          <VisitSaid
            event={{
              ...eventKindOf(form),
              ...NOTHING_SAID,
              ...visitBody(form.visit, eventKindOf(form)),
            }}
          />
        </div>
        {form.terms.trim() && (
          <p className="mt-4 max-w-xl leading-relaxed break-words whitespace-pre-line text-mute">
            <strong className="block text-ink">Terms</strong>
            {form.terms.trim()}
          </p>
        )}
      </Part>
      <Part title="Venue" step={STEP.VENUE} onChange={onChange}>
        <p className="text-lg font-bold break-words">{venue.name}</p>
        {venue.city && <p className="text-mute">{venue.city}</p>}
      </Part>
      <Part title="Tickets" step={STEP.TICKETS} onChange={onChange}>
        <ul className="divide-y divide-line border-b border-line">
          {types.map(({ name, priceMinor, sections, batches }) => (
            <li key={name} className="flex items-baseline justify-between gap-5 py-3 first:pt-0">
              <span className="min-w-0">
                <span className="block text-[1.0625rem] font-bold break-words">{name}</span>
                <span className="block break-words text-mute">
                  {sectionWords(sections, name)}
                  {plural(placesOf(sections), 'place')}
                </span>
                {batches.length > 0 && (
                  <span className="figures block break-words text-mute">
                    {batchesInWords(
                      batchesToSend(batches, priceMinor, venue.timezone),
                      venue.timezone,
                    )}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <span className="figures block text-lg font-bold">
                  {formatPrice(priceMinor, CURRENCY)}
                </span>
                {priceMinor > 0 && (
                  <span className="figures block text-mute">
                    Buyers pay {formatMoney(asBuyerPays(priceMinor).priceMinor, CURRENCY)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="figures mt-4 text-lg leading-snug">
          <strong>{dates > 1 ? `${plural(dates, 'date')} with ${places} each` : places}.</strong>{' '}
          {worth > 0
            ? `${types.some(({ batches }) => batches.length > 0) ? 'Up to ' : ''}${formatMoney(worth, CURRENCY)} if every ticket sells, before Kataar's fee.`
            : 'All of them free.'}
        </p>
        <p className="mt-1 text-mute">
          {limitWords(form.maxTickets, form.limitPerPerson ? form.maxPerPerson : null)} Buyers have{' '}
          {plural(Math.round(form.holdSeconds / 60), 'minute')} to pay.
        </p>
      </Part>
      <Part title="Sales" step={STEP.TICKETS} onChange={onChange}>
        <Sales form={form} venue={venue} />
      </Part>
      <div className="border-t border-line pt-6">{check}</div>
    </div>
  );
};

const Sales = ({ form, venue }: { form: EventForm; venue: Venue }) => {
  const opening = openingOf(form, venue.timezone);
  return (
    <>
      <p className="figures text-lg font-bold">
        {opening === null
          ? 'Sales open as soon as it is on sale'
          : `Sales open ${formatDayTime(new Date(opening).toISOString(), venue.timezone)}`}
      </p>
      <p className="figures text-lg font-bold">
        They end{' '}
        {salesEndWords({ salesEndAt: null, ...timesToSend(form, venue.timezone) }, venue.timezone)}
        {form.shape === TIMES_SHAPE.SERIES && ', date by date'}
      </p>
      <p className="text-mute">{roomWords(form.waitingRoom, opening !== null)}</p>
    </>
  );
};

const roomWords = (waitingRoom: boolean, opensLater: boolean): string => {
  if (!waitingRoom) {
    return 'No waiting room. Everyone can choose at the same time.';
  }
  return opensLater
    ? 'With a waiting room. Everyone who joins before then gets a random place in line.'
    : 'With a waiting room. Buyers stand in line in the order they come.';
};

/** Which sections a ticket is for, unless its name says so already. */
const sectionWords = (sections: Venue['sections'], name: string): string => {
  if (sections.length === 1 && sections[0]!.name === name) {
    return '';
  }
  if (sections.length > SECTIONS_NAMED) {
    return `${sections.length} sections, `;
  }
  return `${sections.map((section) => section.name).join(', ')}. `;
};

const Part = ({
  title,
  step,
  onChange,
  children,
}: {
  title: string;
  step: Step;
  onChange(step: Step): void;
  children: ReactNode;
}) => {
  return (
    <section aria-label={title} className="border-t border-line pt-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold text-mute">{title}</h3>
        <TextButton aria-label={`Change ${title.toLowerCase()}`} onClick={() => onChange(step)}>
          <Edit />
          Change
        </TextButton>
      </div>
      {children}
    </section>
  );
};

const whereBought = ({ onExplore }: EventForm, isPass: boolean): string => {
  if (isPass) {
    return 'Buyers find it on the page of the dates';
  }
  return onExplore ? 'On Explore' : 'Not on Explore, only for people with your link';
};
