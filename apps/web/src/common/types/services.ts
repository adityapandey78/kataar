import type * as shared from '@kataar/shared';
import type {
  AccountView,
  GROUP_EVENTS_BY,
  Json,
  MoneyView,
  OrderList,
  OrderView,
  ShowList,
  ShowNames,
  ShowSales,
  TeamView,
} from '@kataar/shared';
import type { UPLOAD_STEP } from '@/common/constants/progress';
import type { Viewer } from '@/common/types/viewer';

export type Account = Json<AccountView>;

export type ActiveOrganization = NonNullable<Account['active']>;

export type Shows = Json<ShowList>;

export type Show = Shows['shows'][number];

export type ShowName = Json<ShowNames>['shows'][number];

export type Sales = Json<ShowSales>;

export type SectionSales = Sales['sections'][number];

export type Orders = Json<OrderList>;

export type Order = Orders['orders'][number];

export type OrderDetails = Json<OrderView>;

export type Money = Json<MoneyView>;

export type Receipt = NonNullable<Sales['money']>;

export interface ShowQuery {
  limit?: number;
  /** One row for all dates of a series. */
  group?: typeof GROUP_EVENTS_BY.SERIES;
}

export interface OrderQuery {
  /** Moments, and not days. */
  from?: string;
  to?: string;
  eventId?: string | null;
  status?: string | null;
  refundRefused?: 'true' | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}

export interface Looking {
  viewer: Viewer;
  loading: boolean;
  /** Nobody is signed in, for certain. Without an answer it is not: a bad connection signs nobody out. */
  signedOut: boolean;
  /** It could not be found out. */
  failed: boolean;
  refresh(): Promise<void>;
}

export interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  remove(widgetId: string): void;
}

export type Wishes = shared.Json<shared.Wishes>;

export type WishedEvents = shared.Json<shared.WishedEvents>;

export type MyTickets = shared.Json<shared.MyTickets>;

export type MyTicket = MyTickets['tickets'][number];

export type MyHold = MyTickets['holds'][number];

export type MyRefund = MyTickets['refunds'][number];

export type Team = Json<TeamView>;

/** As the API answers when a file is expected. */
export interface Expected {
  id: string;
  upload: { url: string; headers: Record<string, string> };
}

export type Progress =
  | { step: typeof UPLOAD_STEP.SENDING; /** 0 to 1. */ share: number }
  | { step: typeof UPLOAD_STEP.CHECKING };

export interface Way<Answer, Result> {
  /** Asks for the address to send it to. */
  expect(): Promise<Expected>;
  /** As long as that address takes a file. Not by its `expiresAt`: the clock of a phone can be wrong. */
  sendForMs: number;
  /** Has to be safe to say again. */
  sent(id: string): Promise<Answer>;
  look(id: string): Promise<Answer>;
  /** Null while it is not known yet. A refusal is thrown. */
  resultOf(answer: Answer): Result | null;
  lookEveryMs: number;
  lookForMs: number;
  /** When the storage did not take it, and when no result came in time. */
  words: { lost: string; slow: string };
}
