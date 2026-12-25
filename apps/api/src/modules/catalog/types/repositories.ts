import type { EventSetup } from '@kataar/shared';

export type EventPrices = Pick<EventSetup, 'ticketTypes' | 'sectionLimits'>;
