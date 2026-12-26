import { MINUTE_MS, HTTP_METHOD } from '@kataar/shared';
import { toQueryString } from '@/common/helpers/query-string';
import { api, apiUrl, toApiError } from '@/common/services/api';
import type { ReportQuestion, Report } from '@/modules/money/types/services';

/** The answer remembers what was asked, so old figures never stand under new dates. */
export const reportQuery = (asked: ReportQuestion) => ({
  key: ['report', asked],
  fetch: async () => ({
    asked,
    report: await api<Report>(HTTP_METHOD.GET, `/v1/reports/sales?${toQueryString({ ...asked })}`),
  }),
});

/** Whole before it is saved, so a file that breaks off is an error and not half a list. */
export const downloadOrders = async (asked: ReportQuestion): Promise<void> => {
  const response = await fetch(`${apiUrl}/v1/reports/orders.csv?${toQueryString({ ...asked })}`, {
    credentials: 'include',
  });
  if (!response.ok) {
    throw toApiError(response.status, await response.json().catch(() => null), false);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `orders-${asked.from}-to-${asked.to}.csv`;
  link.click();
  // Some browsers read it only after the click is over
  setTimeout(() => URL.revokeObjectURL(url), MINUTE_MS);
};
