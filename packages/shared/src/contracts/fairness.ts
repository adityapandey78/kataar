/** Only counts, never names. */
export interface FairnessReport {
  /** Box office and API sales have no buyer, and are left out. */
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
  unchecked: number;
}
