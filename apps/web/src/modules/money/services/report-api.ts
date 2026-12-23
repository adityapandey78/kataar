import type { Json, SalesReport } from '@kataar/shared';
import type { DayRange } from '@/common/helpers/calendar';
import { api, apiUrl, refusal } from '@/common/services/api';
import { query } from '@/common/services/sales';

export type Report = Json<SalesReport>;

export interface Question extends DayRange {
  eventId: string | null;
}

export const fetchReport = (question: Question) => api<Report>('GET', `/v1/reports/sales?${query({ ...question })}`);

/** Whole before it is saved, so a file that breaks off is an error and not half a list. */
export async function downloadOrders(question: Question): Promise<void> {
  const response = await fetch(`${apiUrl}/v1/reports/orders.csv?${query({ ...question })}`, { credentials: 'include' });
  if (!response.ok) throw refusal(response.status, await response.json().catch(() => null), false);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `orders-${question.from}-to-${question.to}.csv`;
  link.click();
  // Some browsers read it only after the click is over
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
