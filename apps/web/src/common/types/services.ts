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

export interface ViewerState {
  viewer: Viewer;
  loading: boolean;
  /** Without an answer it is not: a bad connection signs nobody out. */
  signedOut: boolean;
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

export interface PendingUpload {
  id: string;
  upload: { url: string; headers: Record<string, string> };
}

export type Progress =
  | { step: typeof UPLOAD_STEP.SENDING; /** 0 to 1. */ share: number }
  | { step: typeof UPLOAD_STEP.CHECKING };

export interface UploadFlow<Answer, Result> {
  createUpload(): Promise<PendingUpload>;
  /** Not by its `expiresAt`: the clock of a phone can be wrong. */
  sendForMs: number;
  /** Has to be safe to say again. */
  confirmSent(id: string): Promise<Answer>;
  checkStatus(id: string): Promise<Answer>;
  /** Null while it is not known yet. A refusal is thrown. */
  toResult(answer: Answer): Result | null;
  pollIntervalMs: number;
  pollTimeoutMs: number;
  messages: { lost: string; slow: string };
}
