/** How fair a sale was, in counts and never in names. */
export interface FairnessReport {
  /** How many buyers have 1 ticket, 2 tickets, and so on. Box office and API sales have no buyer, and are left out. */
  byTickets: { tickets: number; buyers: number }[];
  /** People at the browser check, to about one in a hundred. Null when nobody was asked, and 90 days after the last one was. */
  check: CheckFigures | null;
  /** Everyone of the draw who has come in, by whole minutes since sales opened. Null until the first one has, and 90 days after the event. */
  waits: { minutes: number; people: number }[] | null;
}

export interface CheckFigures {
  asked: number;
  /** Solved it, or were let in without because the check itself did not answer. */
  through: number;
  /** Of those, how many were let in without. */
  unchecked: number;
}
