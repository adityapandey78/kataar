import { REPORT_REASON, type ReportReason } from '@kataar/shared';
import { ORGANIZER_CHECK_STATE } from '@/common/constants/trust.js';
import { dayOf, eventPageOf, letter } from '@/worker/domain/mails/letter.js';
import type { Letter, MailContext } from '@/worker/types/domain.js';

export const storeWaitsForCheck = (context: MailContext): Letter | null => {
  const { web, store, seller, check, event } = context;
  if (!event || check?.state !== ORGANIZER_CHECK_STATE.WAITING) {
    return null;
  }
  return letter(`Waits for a check: ${store.name}`, [
    `${store.name}: ${web}/${store.slug}`,
    seller ? contactOf(seller) : 'They have not said who they are yet, so they cannot be approved.',
    `First event: ${event.name}, ${dayOf(event)}, ${event.venue}\n${eventPageOf(context)}`,
    `pnpm operator approve ${store.slug}\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
  ]);
};

export const storeHasChanged = ({ web, store, seller, check }: MailContext): Letter | null => {
  if (check?.state !== ORGANIZER_CHECK_STATE.APPROVED || !seller) {
    return null;
  }
  return letter(`Not the same any more: ${store.name}`, [
    `${store.name} has changed its name, its legal name or its phone number since we said yes: ${web}/${store.slug}`,
    contactOf(seller),
    `Are they still who we checked? If not:\npnpm operator not-yet ${store.slug} "Why, in a sentence they read"`,
  ]);
};

export const reportCameIn = (context: MailContext): Letter | null => {
  const { store, event, videos, report } = context;
  if (!event || !report || report.answer) {
    return null;
  }
  return letter(`Report: ${event.name}`, [
    `${REASON_SENTENCES[report.reason]}\n${report.email ? `They want an answer: ${report.email}` : 'They want no answer.'}`,
    report.details ? `They wrote: ${report.details}` : 'They wrote nothing more.',
    `${event.name}, ${dayOf(event)}, ${event.venue}, by ${store.name}\n${eventPageOf(context)}`,
    ...(videos.ofEvent || videos.greetings.length > 0 ? [takeDowns(event.id, videos)] : []),
    `pnpm operator off-explore ${event.id} "Why"\npnpm operator stop ${event.id} "Why"\npnpm operator answer ${report.id} nothing_found "Why"`,
  ]);
};

const contactOf = ({ legalName, phone, email }: NonNullable<MailContext['seller']>) =>
  [legalName, phone ?? 'No phone number', email].join('\n');

/** What it shows, each with the way to take it down. */
const takeDowns = (eventId: string, { ofEvent, greetings }: MailContext['videos']): string =>
  [
    ...(ofEvent ? [`It shows a video:\npnpm operator take-video ${eventId}`] : []),
    ...greetings.map(
      ({ id, performer }) =>
        `It shows a greeting from ${performer}:\npnpm operator take-greeting ${eventId} ${id}`,
    ),
  ].join('\n');

const REASON_SENTENCES: Record<ReportReason, string> = {
  [REPORT_REASON.NOT_REAL]: 'It is not real.',
  [REPORT_REASON.WRONG_DETAILS]: 'The details are wrong.',
  [REPORT_REASON.MY_WORK]: 'It uses their picture or name.',
  [REPORT_REASON.NOT_ALLOWED]: 'It is not allowed or not safe.',
  [REPORT_REASON.WRONG_CATEGORY]: 'It is in the wrong category.',
};
