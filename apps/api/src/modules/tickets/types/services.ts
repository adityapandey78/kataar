export interface SoldBooking {
  orgId: string;
  eventId: string;
  bookingId: string;
  ownerId: string | null;
  soldAt: Date;
  /** What each costs, by ticket type. */
  prices: Map<string, number>;
  seats: { seatId: string; sectionId: string; ticketTypeId: string }[];
  generalAdmission: { sectionId: string; ticketTypeId: string; quantity: number }[];
}
