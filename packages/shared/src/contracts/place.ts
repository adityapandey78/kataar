export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** One way into a venue. */
export interface Gate {
  name: string;
  /** Null: nobody said where exactly. */
  coordinates: Coordinates | null;
  /** What helps to find it: "Metro side". */
  note: string | null;
}
