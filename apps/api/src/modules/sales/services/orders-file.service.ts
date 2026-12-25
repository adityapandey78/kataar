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
import { loadOrders } from '@/modules/sales/repositories/orders.js';
import { loadReceiptsByCheckout } from '@/modules/sales/repositories/receipts.js';
import type { FoundOrder, OrderSearch } from '@/modules/sales/types/repositories.js';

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
    const readPage = (before?: string) =>
      this.readPage(orgId, { eventId, from: start, to: end, before, limit: PAGE });
    const firstPage = await readPage();
    await this.audit.recordForOrg(orgId, {
      actor: auditActorFor(principal),
      action: AUDIT_ACTION.ORDERS_DOWNLOADED,
      ...(eventId !== undefined && { target: { type: AUDIT_TARGET_TYPE.EVENT, id: eventId } }),
      metadata: { from, to },
    });

    const pages = async function* () {
      yield CSV_START + csvLine(COLUMNS) + firstPage.lines;
      let { lastId } = firstPage;
      while (lastId !== undefined) {
        const page = await readPage(lastId);
        yield page.lines;
        ({ lastId } = page);
      }
    };
    return Readable.from(pages());
  }

  /** `lastId` is where the next page starts, if there is one. */
  // ponytail: every page adds up the whole ledger, so 20,000 orders take some seconds.
  // Make the file in a workflow and mail a link when an organizer has more.
  private readPage(orgId: string, search: OrderSearch) {
    return this.tenantDb.forReport(orgId, async (tx) => {
      const orders = await loadOrders(tx, search);
      const receipts = await loadReceiptsByCheckout(
        tx,
        orders.flatMap(({ checkoutId }) => checkoutId ?? []),
      );
      const lines = orders.map((order) =>
        orderLine(order, receipts.get(order.checkoutId ?? '') ?? NO_MONEY),
      );
      return {
        lastId: orders.length < search.limit ? undefined : orders.at(-1)?.id,
        lines: lines.join(''),
      };
    });
  }
}

const orderLine = (
  order: FoundOrder,
  { refundedMinor, feeMinor, gstMinor, yoursMinor }: typeof NO_MONEY,
): string => {
  const { event, buyer, currency } = order;
  const amounts = [order.totalMinor, refundedMinor, feeMinor, gstMinor, yoursMinor];
  // In the order of `COLUMNS`
  return csvLine([
    order.reference,
    sheetTime(order.createdAt, REPORT_TIMEZONE),
    order.status,
    escapeFormula(event.name),
    sheetTime(event.startsAt, event.timezone),
    escapeFormula(buyer?.name ?? ''),
    escapeFormula(buyer?.email ?? ''),
    order.tickets,
    currency,
    ...amounts.map((minor) => inMajorUnits(minor, currency)),
    order.provider ?? '',
    order.providerPaymentId ?? '',
    order.boxOffice?.paidBy ?? '',
  ]);
};
