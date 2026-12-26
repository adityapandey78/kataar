import type {
  DiscoveredEvent,
  EventDetails,
  Json,
  LiveMessages,
  SeatMap,
  SeriesDates,
} from '@kataar/shared';

export interface RecordedEvent {
  /** Null for a date of a series that no list shows, and for what is over. */
  card: Json<DiscoveredEvent> | null;
  details: Json<EventDetails>;
  seatMap: Json<SeatMap> | null;
  free: LiveMessages['snapshot'];
}

export interface Places {
  recordedAt: string;
  /** Ids of what Explore shows, the soonest first. */
  explore: string[];
  /** The same, the newest first. */
  newest: string[];
  picked: string[];
  stores: Record<string, { name: string; events: string[] }>;
  series: Record<string, Json<SeriesDates>>;
}
