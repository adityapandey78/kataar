import type { ReactNode } from 'react';
import { toBuyerPrice, MAX_AGE } from '@kataar/shared';
import { EventTimes } from '@/common/components/event-times';
import { Edit } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { TextButton } from '@/common/components/text-button';
import { CURRENCY } from '@/common/constants/currency';
import { ageInWords } from '@/common/helpers/age';
import { formatDayTime, formatMoney, formatPrice, plural } from '@/common/helpers/format';
import { languagesInWords } from '@/common/helpers/languages';
import { PeopleLines } from '@/modules/shows/components/people-lines';
import { VisitSummary } from '@/modules/shows/components/visit-summary';
import { TIMES_SHAPE } from '@/modules/shows/constants/form';
import { STEP, type Step } from '@/modules/shows/constants/wizard-step';
import { toBatchesBody } from '@/modules/shows/helpers/batch-form';
import { batchesText } from '@/modules/shows/helpers/batch-text';
import { datesText } from '@/modules/shows/helpers/dates-text';
import { toIso, toTimesBody } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { toPeopleBody } from '@/modules/shows/helpers/people-form';
import { getSeriesDates } from '@/modules/shows/helpers/series-form';
import {
  calculateMaxRevenue,
  countPlaces,
  ticketLimitText,
  toTicketTypes,
} from '@/modules/shows/helpers/ticket-form';
import { salesEndText } from '@/modules/shows/helpers/times-text';
import { typeLabel } from '@/modules/shows/helpers/type-choice';
import { getEventKind } from '@/modules/shows/helpers/type-form';
import { NO_VISIT_ANSWERS, toVisitBody } from '@/modules/shows/helpers/visit-form';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { ReviewStepProps } from '@/modules/shows/types/components';
import type { EventForm, TicketType } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

const MAX_NAMED_SECTIONS = 4;

export const ReviewStep = ({
  form,
  isPass,
  venue,
  seed,
  posterNote,
  listingCheck,
  onStep,
}: ReviewStepProps) => (
  <div className="grid gap-9">
    <div className="lg:hidden">
      <Poster
        seed={seed}
        name={form.name.trim()}
        picture={form.poster}
        className="mb-4 aspect-[4/5] w-full max-w-72"
      />
      {posterNote}
    </div>
    <ReviewPart title="Details" step={STEP.DETAILS} onStep={onStep}>
      <DetailsReview form={form} isPass={isPass} timezone={venue.timezone} />
    </ReviewPart>
    <ReviewPart title="Venue" step={STEP.VENUE} onStep={onStep}>
      <p className="text-lg font-bold break-words">{venue.name}</p>
      {venue.city && <p className="text-mute">{venue.city}</p>}
    </ReviewPart>
    <ReviewPart title="Tickets" step={STEP.TICKETS} onStep={onStep}>
      <TicketsReview form={form} venue={venue} />
    </ReviewPart>
    <ReviewPart title="Sales" step={STEP.TICKETS} onStep={onStep}>
      <SalesReview form={form} timezone={venue.timezone} />
    </ReviewPart>
    <div className="border-t border-line pt-6">{listingCheck}</div>
  </div>
);

const ReviewPart = ({
  title,
  step,
  onStep,
  children,
}: {
  title: string;
  step: Step;
  onStep(step: Step): void;
  children: ReactNode;
}) => (
  <section aria-label={title} className="border-t border-line pt-4">
    <div className="mb-2 flex items-center justify-between">
      <h3 className="font-semibold text-mute">{title}</h3>
      <TextButton aria-label={`Change ${title.toLowerCase()}`} onClick={() => onStep(step)}>
        <Edit />
        Change
      </TextButton>
    </div>
    {children}
  </section>
);

const DetailsReview = ({
  form,
  isPass,
  timezone,
}: {
  form: EventForm;
  isPass: boolean;
  timezone: string;
}) => {
  const kind = getEventKind(form);
  const ageAndLanguages = [
    ageInWords(parseWholeNumber(form.minAge, MAX_AGE)),
    form.languages.length > 0 && `In ${languagesInWords(form.languages)}`,
  ];
  return (
    <>
      <p className="display text-[2.25rem] !leading-none break-words">{form.name.trim()}</p>
      <p className="mt-3 text-lg">{typeLabel(form.type)}</p>
      <p className="figures text-lg">
        {form.shape === TIMES_SHAPE.SERIES ? (
          datesText(form)
        ) : (
          <EventTimes event={toTimesBody(form, timezone)} timezone={timezone} night />
        )}
      </p>
      <p className="text-lg">{ageAndLanguages.filter(Boolean).join('. ')}</p>
      <p className="text-lg">{whereToFindText(form, isPass)}</p>
      {form.about.trim() && (
        <p className="mt-4 max-w-xl leading-relaxed break-words whitespace-pre-line text-mute">
          {form.about.trim()}
        </p>
      )}
      <PeopleLines {...toPeopleBody(form.people)} />
      <div className="mt-4">
        <VisitSummary event={{ ...kind, ...NO_VISIT_ANSWERS, ...toVisitBody(form.visit, kind) }} />
      </div>
      {form.terms.trim() && (
        <p className="mt-4 max-w-xl leading-relaxed break-words whitespace-pre-line text-mute">
          <strong className="block text-ink">Terms</strong>
          {form.terms.trim()}
        </p>
      )}
    </>
  );
};

const TicketsReview = ({ form, venue }: { form: EventForm; venue: Venue }) => {
  const types = toTicketTypes(form, venue);
  const dateCount = form.shape === TIMES_SHAPE.SERIES ? getSeriesDates(form).length : 1;
  const places = plural(countPlaces(types.flatMap(({ sections }) => sections)), 'place');
  const maxRevenue = calculateMaxRevenue(types) * dateCount;
  const upTo = types.some(({ batches }) => batches.length > 0) ? 'Up to ' : '';
  return (
    <>
      <ul className="divide-y divide-line border-b border-line">
        {types.map((type) => (
          <TicketTypeRow key={type.name} type={type} timezone={venue.timezone} />
        ))}
      </ul>
      <p className="figures mt-4 text-lg leading-snug">
        <strong>
          {dateCount > 1 ? `${plural(dateCount, 'date')} with ${places} each` : places}.
        </strong>{' '}
        {maxRevenue > 0
          ? `${upTo}${formatMoney(maxRevenue, CURRENCY)} if every ticket sells, before Kataar's fee.`
          : 'All of them free.'}
      </p>
      <p className="mt-1 text-mute">
        {ticketLimitText(form.maxTickets, form.limitPerPerson ? form.maxPerPerson : null)} Buyers
        have {plural(Math.round(form.holdSeconds / 60), 'minute')} to pay.
      </p>
    </>
  );
};

const TicketTypeRow = ({
  type: { name, priceMinor, sections, batches },
  timezone,
}: {
  type: TicketType;
  timezone: string;
}) => (
  <li className="flex items-baseline justify-between gap-5 py-3 first:pt-0">
    <span className="min-w-0">
      <span className="block text-[1.0625rem] font-bold break-words">{name}</span>
      <span className="block break-words text-mute">
        {sectionsText(sections, name)}
        {plural(countPlaces(sections), 'place')}
      </span>
      {batches.length > 0 && (
        <span className="figures block break-words text-mute">
          {batchesText(toBatchesBody(batches, priceMinor, timezone), timezone)}
        </span>
      )}
    </span>
    <span className="shrink-0 text-right">
      <span className="figures block text-lg font-bold">{formatPrice(priceMinor, CURRENCY)}</span>
      {priceMinor > 0 && (
        <span className="figures block text-mute">
          Buyers pay {formatMoney(toBuyerPrice(priceMinor).priceMinor, CURRENCY)}
        </span>
      )}
    </span>
  </li>
);

const SalesReview = ({ form, timezone }: { form: EventForm; timezone: string }) => {
  const opening = getOpeningMoment(form, timezone);
  return (
    <>
      <p className="figures text-lg font-bold">
        {opening === null
          ? 'Sales open as soon as it is on sale'
          : `Sales open ${formatDayTime(toIso(opening), timezone)}`}
      </p>
      <p className="figures text-lg font-bold">
        They end {salesEndText({ salesEndAt: null, ...toTimesBody(form, timezone) }, timezone)}
        {form.shape === TIMES_SHAPE.SERIES && ', date by date'}
      </p>
      <p className="text-mute">{waitingRoomText(form.waitingRoom, opening !== null)}</p>
    </>
  );
};

const waitingRoomText = (hasWaitingRoom: boolean, opensLater: boolean): string => {
  if (!hasWaitingRoom) {
    return 'No waiting room. Everyone can choose at the same time.';
  }
  return opensLater
    ? 'With a waiting room. Everyone who joins before then gets a random place in the queue.'
    : 'With a waiting room. Buyers queue in the order they come.';
};

const sectionsText = (sections: Venue['sections'], ticketName: string): string => {
  if (sections.length === 1 && sections[0]!.name === ticketName) {
    return '';
  }
  if (sections.length > MAX_NAMED_SECTIONS) {
    return `${sections.length} sections, `;
  }
  return `${sections.map(({ name }) => name).join(', ')}. `;
};

const whereToFindText = ({ onExplore }: EventForm, isPass: boolean): string => {
  if (isPass) {
    return 'Buyers find it on the page of the dates';
  }
  return onExplore ? 'On Explore' : 'Not on Explore, only for people with your link';
};
