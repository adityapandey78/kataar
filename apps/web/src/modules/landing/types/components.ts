import type { KeyboardEvent } from 'react';
import type { Box, PlacedSection } from '@/common/types/helpers';
import type { ExampleSaleNews, ExampleSeat } from '@/modules/landing/constants/sale';
import type { ExampleSale } from '@/modules/landing/types/helpers';

export interface Seat {
  section: string;
  row: string;
  number: number;
}

export interface PricedSeat extends Seat {
  priceMinor: number;
}

interface PlacedSeat extends PricedSeat {
  colour: string;
  transform: string;
}

export interface ExampleShow {
  name: string;
  seed: string;
  seat: Seat;
  setName(name: string): void;
  setSeed(seed: string): void;
  setSeat(seat: Seat): void;
}

export interface SeatMapProps {
  showName: string;
  sale: ExampleSale;
  onToggle(index: number): void;
}

export interface SeatButtonProps {
  seat: PlacedSeat;
  index: number;
  state: ExampleSeat;
  isChoosing: boolean;
  isFocusable: boolean;
  onPress(): void;
  onKeyDown(event: KeyboardEvent<SVGGElement>): void;
}

export interface SaleCounterProps {
  sale: ExampleSale;
  yourSeats: PricedSeat[];
  freeCount: number;
  onHold(): void;
  onPay(): void;
  onRelease(): void;
  onStartAgain(): void;
}

export interface SeatsLeftProps {
  freeCount: number;
  news: ExampleSaleNews | null;
  pickedCount: number;
}

export interface ScreenshotButtonsProps {
  hasScreenshot: boolean;
  isScreenshotOld: boolean;
  onTake(): void;
  onSkip(): void;
  onDrop(): void;
}

export interface ShowNameFieldProps {
  typedName: string;
  placeholder: string;
  onFocus(): void;
  onType(text: string): void;
}

export interface PrintedPoster {
  key: number;
  seed: string;
}

export interface StadiumDrawing {
  box: Box;
  blocks: { section: PlacedSection; seats: Path2D; colour: string }[];
}
