import type { BusinessType, Json, PayoutsView, SalesReport } from '@kataar/shared';
import type { DayRange } from '@/common/types/helpers';

export type Payouts = Json<PayoutsView>;

export type Payout = Payouts['payouts'][number];

export type PayoutAccount = NonNullable<Payouts['account']>;

export interface BankDetails {
  holderName: string;
  accountNumber: string;
  ifsc: string;
}

export interface Payee extends BankDetails {
  legalName: string;
  businessType: BusinessType;
  pan: string;
}

export type Report = Json<SalesReport>;

export interface ReportQuestion extends DayRange {
  eventId: string | null;
}
