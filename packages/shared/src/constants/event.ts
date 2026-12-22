export const EVENT_STATUSES = ['draft', 'on_sale', 'closed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
/** Stores never show drafts. */
export type PublicEventStatus = Exclude<EventStatus, 'draft'>;

export const SECTION_KINDS = ['reserved', 'general_admission'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];
