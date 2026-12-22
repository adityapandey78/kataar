import type { PlacedSection } from '@/lib/seat-geometry';
import type { EventDetails, EventSummary, SeatMapRow, Stage, Store, Ticket, TicketLine } from '@/lib/types';

// The contract between how screens look (this folder) and what they do (the route files, which own data, session,
// timers and network). A screen keeps only visual state, such as an open sheet.

/** The person looking, or null when signed out. */
export type Viewer = { email: string } | null;

export interface ShellProps {
  storeName: string;
  storeSlug: string;
  viewer: Viewer;
  /** Null on the sign-in page itself. */
  signInHref: string | null;
  onSignOut(): void;
  children: React.ReactNode;
}

export interface StoreScreenProps {
  store: Store;
}

export interface SignInScreenProps {
  storeName: string;
  /** `email`: ask for the address. `code`: an 8-digit code was sent to `email`. */
  step: 'email' | 'code';
  email: string;
  busy: boolean;
  error: string | null;
  passkeysSupported: boolean;
  /** Seconds until another code may be asked for; 0 when it may. */
  resendIn: number;
  onEmail(email: string): void;
  onCode(code: string): void;
  onResend(): void;
  onChangeEmail(): void;
  onPasskey(): void;
}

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

export interface CheckoutScreenProps {
  storeSlug: string;
  event: EventSummary;
  lines: TicketLine[];
  totalMinor: number;
  currency: string;
  /** Seconds left to pay. */
  secondsLeft: number;
  /**
   * `ready`: can pay (or claim, when the total is 0). `paying`: the provider's window is open or the payment is being
   * confirmed. `confirmed`: tickets issued. `expired`: time ran out. `refunding`: paid too late, money is going back.
   */
  state: 'ready' | 'paying' | 'confirmed' | 'expired' | 'refunding';
  error: string | null;
  onPay(): void;
  onRelease(): void;
}

export interface TicketsScreenProps {
  storeSlug: string;
  tickets: Ticket[];
  /** Offer to add a passkey, for sign-in without a code next time. */
  offerPasskey: boolean;
  onAddPasskey(): void;
}

export interface TicketScreenProps {
  storeSlug: string;
  ticket: Ticket;
  /** The QR code as an SVG path `d` on a `size` x `size` grid of dark modules; null while it loads. */
  qr: { path: string; size: number } | null;
  /** Seconds until the code changes (codes last 30 seconds). */
  changesIn: number;
  error: string | null;
}
