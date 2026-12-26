import { MINUTE_MS } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { api } from '@/common/services/api';
import type { ReportQuestion, Report } from '@/modules/money/types/services';

/** The answer remembers what was asked, so old figures never stand under new dates. */
export const reportQuery = (asked: ReportQuestion) => ({
  key: ['report', asked],
  fetch: async () => ({
    asked,
    report: await api.get<Report>(`/v1/reports/sales?${toQueryString({ ...asked })}`),
  }),
});

/** Whole before it is saved, so a file that breaks off is an error and not half a list. */
export const downloadOrders = async (asked: ReportQuestion): Promise<void> => {
  const file = await api.get<Blob>(`/v1/reports/orders.csv?${toQueryString({ ...asked })}`, {
    responseType: 'blob',
    // A long list may take its time
    timeout: 0,
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `orders-${asked.from}-to-${asked.to}.csv`;
  link.click();
  // Some browsers read it only after the click is over
  setTimeout(() => URL.revokeObjectURL(url), MINUTE_MS);
};
