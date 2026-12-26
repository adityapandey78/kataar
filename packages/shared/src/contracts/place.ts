export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Gate {
  name: string;
  coordinates: Coordinates | null;
  note: string | null;
}
