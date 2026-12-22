export const EVENT_STATUSES = ['draft', 'on_sale', 'closed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
