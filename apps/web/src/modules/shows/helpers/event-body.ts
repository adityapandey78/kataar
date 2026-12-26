import type { EventCategory } from '@kataar/shared';
import { CURRENCY } from '@/common/constants/currency';
import { toBatchesBody } from '@/modules/shows/helpers/batch-form';
import { toIso, toTimesBody } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { toPeopleBody, toPeopleForm } from '@/modules/shows/helpers/people-form';
import { toRulesBody } from '@/modules/shows/helpers/rules-form';
import { readPlaceLimit, toTicketTypes } from '@/modules/shows/helpers/ticket-form';
import { getEventKind, toKindBody } from '@/modules/shows/helpers/type-form';
import { toVisitBody } from '@/modules/shows/helpers/visit-form';
import type { EventBody, EventForm } from '@/modules/shows/types/helpers';
import type { Setup, Venue } from '@/modules/shows/types/services';

/** Only for a form without errors. */
export const toEventBody = (form: EventForm, venue: Venue): EventBody => {
  const description = form.about.trim();
  const opening = getOpeningMoment(form, venue.timezone);
  const { minAge, allAges, languages, terms } = toRulesBody(form);
  return {
    venueId: venue.id,
    name: form.name.trim(),
    posterId: form.poster?.id ?? null,
    videoId: form.video?.id ?? null,
    videoWords: form.videoWords.trim() || null,
    ...(description && { description }),
    ...toKindBody(form),
    ...(minAge !== null && { minAge }),
    allAges,
    languages,
    ...(terms !== null && { terms }),
    ...toPeopleBody(form.people),
    ...toVisitBody(form.visit, getEventKind(form)),
    ...toTimesBody(form, venue.timezone),
    holdTtlSeconds: form.holdSeconds,
    maxTicketsPerHold: form.maxTickets,
    ...(form.limitPerPerson && { maxTicketsPerPerson: form.maxPerPerson }),
    ...(opening !== null && { salesOpenAt: toIso(opening) }),
    waitingRoom: form.waitingRoom,
    onExplore: form.onExplore,
    ticketTypes: toTicketTypesBody(form, venue),
    sectionLimits: venue.sections.flatMap((section) => {
      const places = readPlaceLimit(form, section);
      return places === null ? [] : [{ sectionId: section.id, places }];
    }),
  };
};

const toTicketTypesBody = (form: EventForm, venue: Venue): EventBody['ticketTypes'] =>
  toTicketTypes(form, venue).map(({ name, priceMinor, sections, batches }) => ({
    name,
    priceMinor,
    currency: CURRENCY,
    sectionIds: sections.map(({ id }) => id),
    ...(batches.length > 0 && { batches: toBatchesBody(batches, priceMinor, venue.timezone) }),
  }));

export const recreateEventRequest = (setup: Setup): EventBody & { category?: EventCategory } => {
  const isOlderThanTypes = setup.type === null && setup.suggestedType === null;
  return {
    venueId: setup.venueId,
    name: setup.name,
    description: setup.description ?? undefined,
    ...(isOlderThanTypes
      ? { category: setup.category }
      : { type: setup.type ?? undefined, suggestedType: setup.suggestedType ?? undefined }),
    posterId: setup.poster?.id ?? null,
    videoId: setup.video?.id ?? null,
    videoWords: setup.video?.words ?? null,
    ...toPeopleBody(toPeopleForm(setup)),

    startsAt: setup.startsAt,
    endsAt: setup.endsAt ?? undefined,
    endIsGuess: setup.endIsGuess,
    doorsAt: setup.doorsAt ?? undefined,

    minAge: setup.minAge ?? undefined,
    allAges: setup.allAges,
    languages: setup.languages,
    terms: setup.terms ?? undefined,
    level: setup.level,
    included: setup.included,
    notIncluded: setup.notIncluded,
    bring: setup.bring,
    weather: setup.weather,
    openingHours: setup.openingHours,
    setting: setup.setting,
    forChildren: setup.forChildren,

    ticketTypes: setup.ticketTypes.map(({ id: _id, ...type }) => type),
    sectionLimits: setup.sectionLimits,
    holdTtlSeconds: setup.holdTtlSeconds,
    maxTicketsPerHold: setup.maxTicketsPerHold,
    maxTicketsPerPerson: setup.maxTicketsPerPerson ?? undefined,
    salesOpenAt: setup.salesOpenAt ?? undefined,
    salesEndAt: setup.salesEndAt ?? undefined,
    waitingRoom: setup.waitingRoom,
    onExplore: setup.onExplore,
  };
};
