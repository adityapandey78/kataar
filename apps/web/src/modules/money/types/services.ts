import type { BusinessType, Json, PayoutsView, SalesReport } from '@kataar/shared';
import type { DayRange } from '@/common/types/helpers';

export type Payouts = Json<PayoutsView>;

export type OnePayout = Payouts['payouts'][number];

export type Account = NonNullable<Payouts['account']>;

export interface Bank {
  holderName: string;
  accountNumber: string;
  ifsc: string;
}

export interface Payee extends Bank {
  legalName: string;
  businessType: BusinessType;
  pan: string;
}

export type Report = Json<SalesReport>;

export interface Period extends DayRange {
  eventId: string | null;
}
