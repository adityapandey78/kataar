import type { PlacedSection } from '@/common/helpers/seat-geometry';
import type { EventDetails, SeatMapRow, Stage, TicketLine } from '@/common/types/event';
import type { Viewer } from '@/common/types/viewer';

// The contract between how the event page looks (components) and what it does (pages/event-page.tsx, which owns data,
// session and network). A component keeps only visual state, such as an open sheet.

export interface SectionAvailability {
  /** Seats or places left; null until live data arrives. */
  left: number | null;
}

export interface OpenSection {
  id: string;
  rows: SeatMapRow[];
  /** By seat index. */
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

/** New functions mean new seat states, so they must keep their identity while nothing changed. */
export interface VenueMapData {
  sections: PlacedSection[];
  stage: Stage | null;
  /** By seat index. */
  isFree(index: number): boolean;
  isSelected(index: number): boolean;
}

export interface EventScreenProps {
  storeSlug: string;
  storeName: string;
  /** Back to where the event was found; null for someone who came another way. */
  exploreHref: string | null;
  event: EventDetails;
  viewer: Viewer;
  signInHref: string;
  /** Whether live updates are arriving right now. */
  live: boolean;
  availability: Record<string, SectionAvailability>;
  /** Null while loading, and for a venue whose sections have no positions. */
  map: VenueMapData | null;
  /** The reserved section whose seats are showing. */
  openSection: OpenSection | null;
  /** Places chosen per general admission section. */
  quantities: Record<string, number>;
  selection: { lines: TicketLine[]; count: number; totalMinor: number; currency: string };
  busy: boolean;
  error: string | null;
  /** A hold the buyer already has for this event; they must pay for it or release it before choosing again. */
  activeHoldHref: string | null;
  onOpenSection(sectionId: string | null): void;
  onToggleSeat(index: number): void;
  onQuantity(sectionId: string, quantity: number): void;
  onHold(): void;
}
