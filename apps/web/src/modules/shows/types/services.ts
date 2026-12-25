import type {
  DateScope,
  EventCancellation,
  EventSetup,
  Greeting,
  Json,
  VenueDetails,
  VenueList,
} from '@kataar/shared';

export type Venue = Json<VenueList>['venues'][number];

export type VenueWithMap = Json<VenueDetails>;

export type Setup = Json<EventSetup>;

export type Cancellation = Json<EventCancellation>;

/** With `DATE_SCOPE.ALL_COMING` also for every other date of its series that is still to come and that the change fits. */
export type WhichDates = DateScope | undefined;

export type NewDate = Pick<Setup, 'startsAt' | 'doorsAt'> & { endsAt?: string };

export interface VideoChange {
  videoId: string | null;
  words: string | null;
}

export type GreetingRow = Json<Greeting>;
