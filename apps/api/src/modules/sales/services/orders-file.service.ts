import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { AUDIT_ACTION, AUDIT_TARGET_TYPE, PERMISSION, REPORT_TIMEZONE } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  CSV_START,
  csvLine,
  escapeFormula,
  inMajorUnits,
  sheetTime,
} from '@/modules/sales/domain/csv.js';
import { periodOf } from '@/modules/sales/domain/period.js';
import type { ReportQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import { orderRows } from '@/modules/sales/services/orders.service.js';
import { receiptsByCheckout } from '@/modules/sales/services/receipts.js';
import type { FoundOrder } from '@/modules/sales/types/services.js';

const PAGE = 1_000;
const COLUMNS = [
  'Order',
  'Sold at (India)',
  'Status',
  'Event',
  'Event starts',
  'Buyer',
  'Email',
  'Tickets',
  'Currency',
  'Total',
  'Refunded',
  'Fee',
  'GST on fee',
  'Yours',
  'Payment company',
  'Payment id',
  'Paid at the box office',
];
const NO_MONEY = { refundedMinor: 0, feeMinor: 0, gstMinor: 0, yoursMinor: 0 };

/** Orders as a file for a spreadsheet, with the buyers' names and addresses, so every download is written down. */
@Injectable()
export class OrdersFileService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
  ) {}

  /** The first orders are read before the file starts, so that what is wrong can still be answered with an error. */
  async open(principal: Principal, { from, to, eventId }: ReportQueryDto): Promise<Readable> {
    assertCan(principal, PERMISSION.ORDER_READ);
    const { orgId } = principal;
    const { start, end } = periodOf({ from, to });
    // ponytail: every page adds up the whole ledger, so 20,000 orders take some seconds.
    // Make the file in a workflow and mail a link when an organizer has more.
    const read = (before?: string) =>
      this.tenantDb.forReport(orgId, async (tx) => {
        const orders = await orderRows(tx, { eventId, from: start, to: end, before, limit: PAGE });
        const receipts = await receiptsByCheckout(
          tx,
          orders.flatMap(({ checkoutId }) => checkoutId ?? []),
        );
        return {
          last: orders.length < PAGE ? undefined : orders.at(-1)?.id,
          lines: orders
            .map((order) => lineOf(order, receipts.get(order.checkoutId ?? '') ?? NO_MONEY))
            .join(''),
        };
      });
    const first = await read();
    await this.audit.recordForOrg(orgId, {
      actor: auditActorFor(principal),
      action: AUDIT_ACTION.ORDERS_DOWNLOADED,
      ...(eventId !== undefined && { target: { type: AUDIT_TARGET_TYPE.EVENT, id: eventId } }),
      metadata: { from, to },
    });

    const pages = async function* () {
      yield CSV_START + csvLine(COLUMNS) + first.lines;
      for (let { last } = first; last !== undefined;) {
        const next = await read(last);
        yield next.lines;
        ({ last } = next);
      }
    };
    return Readable.from(pages());
  }
}

const lineOf = (
  order: FoundOrder,
  { refundedMinor, feeMinor, gstMinor, yoursMinor }: typeof NO_MONEY,
): string => {
  const {
    reference,
    createdAt,
    status,
    event,
    buyer,
    tickets,
    currency,
    provider,
    providerPaymentId,
  } = order;
  return csvLine([
    reference,
    sheetTime(createdAt, REPORT_TIMEZONE),
    status,
    escapeFormula(event.name),
    sheetTime(event.startsAt, event.timezone),
    escapeFormula(buyer?.name ?? ''),
    escapeFormula(buyer?.email ?? ''),
    tickets,
    currency,
    ...[order.totalMinor, refundedMinor, feeMinor, gstMinor, yoursMinor].map((minor) =>
      inMajorUnits(minor, currency),
    ),
    provider ?? '',
    providerPaymentId ?? '',
    order.boxOffice?.paidBy ?? '',
  ]);
};
