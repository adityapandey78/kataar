import { HTTP_METHOD, type Json, type SalesReport } from '@kataar/shared';
import type { DayRange } from '@/common/helpers/calendar';
import { api, apiUrl, refusal } from '@/common/services/api';
import { query } from '@/common/services/sales';

export type Report = Json<SalesReport>;

export interface Period extends DayRange {
  eventId: string | null;
}

/** The answer remembers what was asked, so old figures never stand under new dates. */
export const reportQuestion = (asked: Period) => ({
  key: ['report', asked],
  ask: async () => ({
    asked,
    report: await api<Report>(HTTP_METHOD.GET, `/v1/reports/sales?${query({ ...asked })}`),
  }),
});

/** Whole before it is saved, so a file that breaks off is an error and not half a list. */
export const downloadOrders = async (asked: Period): Promise<void> => {
  const response = await fetch(`${apiUrl}/v1/reports/orders.csv?${query({ ...asked })}`, {
    credentials: 'include',
  });
  if (!response.ok) {
    throw refusal(response.status, await response.json().catch(() => null), false);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `orders-${asked.from}-to-${asked.to}.csv`;
  link.click();
  // Some browsers read it only after the click is over
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
