import { createHmac, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A local stand-in for Razorpay and Stripe: the endpoints Kataar calls, with each provider's documented request and
 * response shapes, credentials, idempotency and over-refund rules, plus "buyer actions" that return webhook deliveries
 * signed exactly as the provider signs them. Tests decide when, how often and in what order deliveries arrive.
 *
 * Written in erasable TypeScript only, so Node can also run it directly (load tests).
 */

export const FAKE_RAZORPAY = {
  keyId: 'rzp_test_fake',
  keySecret: 'rzp_secret_fake',
  webhookSecret: 'rzp_whsec_fake',
};
export const FAKE_STRIPE = { secretKey: 'sk_test_fake', webhookSecret: 'whsec_fake' };

export interface WebhookDelivery {
  provider: 'razorpay' | 'stripe';
  body: string;
  headers: Record<string, string>;
}

interface Refund {
  id: string;
  paymentId: string;
  amount: number;
  ourRefundId: string;
  status: string;
}

interface Payment {
  id: string;
  orderRef: string;
  amount: number;
  currency: string;
  provider: 'razorpay' | 'stripe';
  /** Unix seconds. */
  createdAt: number;
}

interface LinkedAccount {
  id: string;
  productId: string;
  reference: string;
  activation: string;
  details: {
    legal_info?: { pan: string };
    settlement_accounts: { bank_account: { account_number: string } }[];
  };
}

interface Transfer {
  id: string;
  account: string;
  amount: number;
  currency: string;
  notes: Record<string, string>;
  status: string;
  utr: string | null;
  createdAt: number;
}

export class FakePaymentProviders {
  url = '';
  /** Every call Kataar made, for assertions like "created exactly one refund". */
  readonly calls: { method: string; path: string }[] = [];
  readonly orders = new Map<
    string,
    { id: string; amount: number; currency: string; receipt: string }
  >();
  readonly payments = new Map<string, Payment>();
  readonly refunds = new Map<string, Refund>();

  readonly linkedAccounts = new Map<string, LinkedAccount>();
  readonly transfers = new Map<string, Transfer>();
  /** How new linked accounts start out. */
  activation = 'activated';
  /** Set to refuse every transfer with these words. */
  refuseTransfers: string | null = null;
  /** The next transfers are made, but the answer is lost on the way. */
  loseTransferAnswers = 0;
  /** While it is set, nobody hears which payments there were. */
  listsFail = false;
  /** The next refunds are made, but nobody can read the answer. */
  loseRefundAnswers = 0;

  private readonly transferReplies = new Map<string, string>();
  private readonly server: Server;
  private readonly stripeReplies = new Map<string, object>();
  private readonly scriptedFailures: number[] = [];

  constructor() {
    this.server = createServer((request, response) => {
      // A bad test request (an unknown id) answers 500 instead of taking the whole fake down.
      this.handle(request, response).catch((error: unknown) =>
        reply(response, 500, { error: String(error) }),
      );
    });
  }

  static async start(port = 0, host = '127.0.0.1'): Promise<FakePaymentProviders> {
    const fake = new FakePaymentProviders();
    await new Promise<void>((resolve) => fake.server.listen(port, host, resolve));
    fake.url = `http://${host}:${(fake.server.address() as AddressInfo).port}`;
    return fake;
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  /** Ends a scripted outage early. */
  clearFailures(): void {
    this.scriptedFailures.length = 0;
  }

  /** Stripe signs each delivery attempt anew; a redelivered event carries a fresh timestamp. */
  resignedAt(delivery: WebhookDelivery, signedAt: Date): WebhookDelivery {
    if (delivery.provider === 'razorpay') {
      return delivery;
    }
    return this.signStripe(delivery.body, signedAt);
  }

  /** The next `times` calls fail with this HTTP status, as a provider outage or rejection would. */
  failNext(status: number, times = 1): void {
    for (let i = 0; i < times; i++) {
      this.scriptedFailures.push(status);
    }
  }

  refundsOf(paymentId: string): Refund[] {
    return [...this.refunds.values()].filter((refund) => refund.paymentId === paymentId);
  }

  /** An order on the same provider account that Kataar never created (another app, the dashboard). */
  razorpayOrderMadeOutsideKataar(amount: number): string {
    const order = { id: this.newId('order'), amount, currency: 'INR', receipt: 'not-kataar' };
    this.orders.set(order.id, order);
    return order.id;
  }

  // Buyer actions: each returns the webhook the provider would send.

  razorpayPays(orderId: string): WebhookDelivery {
    const order = this.mustFind(this.orders, orderId);
    const payment = this.addRazorpayPayment(order.id, order.amount, order.currency);
    return this.razorpayEvent('payment.captured', 'payment', {
      id: payment.id,
      entity: 'payment',
      order_id: order.id,
      amount: payment.amount,
      currency: payment.currency,
      status: 'captured',
    });
  }

  razorpayPaymentFails(orderId: string): WebhookDelivery {
    const order = this.mustFind(this.orders, orderId);
    return this.razorpayEvent('payment.failed', 'payment', {
      id: this.newId('pay'),
      entity: 'payment',
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      status: 'failed',
      error_description: 'Payment declined by bank',
    });
  }

  razorpayRefundSettles(
    refundId: string,
    outcome: 'processed' | 'failed' = 'processed',
  ): WebhookDelivery {
    const refund = this.mustFind(this.refunds, refundId);
    refund.status = outcome;
    return this.razorpayEvent(`refund.${outcome}`, 'refund', {
      id: refund.id,
      entity: 'refund',
      payment_id: refund.paymentId,
      amount: refund.amount,
      status: outcome,
      notes: { kataar_refund_id: refund.ourRefundId },
    });
  }

  stripePays(intentId: string, signedAt = new Date()): WebhookDelivery {
    const intent = this.mustFind(this.orders, intentId);
    this.payments.set(intent.id, {
      id: intent.id,
      orderRef: intent.id,
      amount: intent.amount,
      currency: intent.currency,
      provider: 'stripe',
      createdAt: nowSeconds(),
    });
    return this.stripeEvent(
      'payment_intent.succeeded',
      {
        id: intent.id,
        object: 'payment_intent',
        amount_received: intent.amount,
        currency: intent.currency,
        status: 'succeeded',
      },
      signedAt,
    );
  }

  stripePaymentFails(intentId: string, signedAt = new Date()): WebhookDelivery {
    const intent = this.mustFind(this.orders, intentId);
    return this.stripeEvent(
      'payment_intent.payment_failed',
      {
        id: intent.id,
        object: 'payment_intent',
        status: 'requires_payment_method',
        last_payment_error: { message: 'Your card was declined.' },
      },
      signedAt,
    );
  }

  /** The buyer's bank sends back a refund Stripe had already reported as paid. */
  stripeRefundComesBack(refundId: string, signedAt = new Date()): WebhookDelivery {
    const refund = this.mustFind(this.refunds, refundId);
    refund.status = 'failed';
    return this.stripeEvent('refund.failed', stripeRefund(refund), signedAt);
  }

  /** The bank has the money of a transfer. */
  bankReceives(transferId: string): string {
    return (this.mustFind(this.transfers, transferId).utr ??= this.newId('UTR'));
  }

  transfersTo(reference: string): Transfer[] {
    const account = [...this.linkedAccounts.values()].find(
      (linked) => linked.reference === reference,
    );
    return [...this.transfers.values()].filter((transfer) => transfer.account === account?.id);
  }

  // HTTP side: what Kataar calls.

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://fake');
    const path = url.pathname;
    const method = request.method ?? 'GET';
    this.calls.push({ method, path });
    const raw = await readBody(request);

    const failure = this.scriptedFailures.shift();
    if (failure !== undefined) {
      return reply(response, failure, { error: { description: `Scripted failure ${failure}` } });
    }

    if (this.listsFail && method === 'GET' && ['/v1/payments', '/v1/events'].includes(path)) {
      return reply(response, 503, { error: { description: 'No lists tonight' } });
    }

    const razorpayRefund = /^\/v1\/payments\/([^/]+)\/refunds?$/.exec(path);
    if (method === 'POST' && path === '/v1/orders') {
      return this.razorpayCreateOrder(request, response, raw);
    }
    if (razorpayRefund) {
      return this.razorpayRefunds(request, response, method, razorpayRefund[1] ?? '', raw);
    }
    if (method === 'POST' && path === '/v1/payment_intents') {
      return this.stripeCreateIntent(request, response, raw);
    }
    if (method === 'POST' && path === '/v1/refunds') {
      return this.stripeCreateRefund(request, response, raw);
    }
    // Test control, for load tests that drive the fake over HTTP: the buyer pays; answers the webhook to deliver.
    const buyerPays = /^\/test\/razorpay\/orders\/([^/]+)\/pay$/.exec(path);
    if (method === 'POST' && buyerPays) {
      return reply(response, 200, this.razorpayPays(buyerPays[1] ?? ''));
    }
    // The newest refund of this order arrives or is refused; an error until there is one on its way.
    const refundSettles = /^\/test\/razorpay\/orders\/([^/]+)\/refund\/(processed|failed)$/.exec(
      path,
    );
    if (method === 'POST' && refundSettles) {
      const [, orderId, outcome] = refundSettles;
      const waiting = [...this.refunds.values()].findLast(
        (refund) =>
          refund.status === 'pending' && this.payments.get(refund.paymentId)?.orderRef === orderId,
      );
      return reply(
        response,
        200,
        this.razorpayRefundSettles(waiting?.id ?? 'refund yet', outcome as 'processed' | 'failed'),
      );
    }
    if (path.startsWith('/v2/accounts')) {
      return this.razorpayAccounts(request, response, method, path, raw);
    }
    if (path.startsWith('/v1/transfers')) {
      return this.razorpayTransfers(request, response, method, url, raw);
    }
    if (method === 'GET' && path === '/v1/payments') {
      return this.razorpayListPayments(request, response, url.searchParams);
    }
    if (method === 'GET' && path === '/v1/events') {
      return this.stripeListSucceededEvents(request, response, url.searchParams);
    }
    return reply(response, 404, { error: { description: `No fake for ${method} ${path}` } });
  }

  private razorpayAuthorized(request: IncomingMessage): boolean {
    const expected = `Basic ${Buffer.from(`${FAKE_RAZORPAY.keyId}:${FAKE_RAZORPAY.keySecret}`).toString('base64')}`;
    return request.headers.authorization === expected;
  }

  private razorpayCreateOrder(
    request: IncomingMessage,
    response: ServerResponse,
    raw: string,
  ): void {
    if (!this.razorpayAuthorized(request)) {
      return razorpayError(response, 401, 'Authentication failed');
    }
    const body = JSON.parse(raw) as { amount: number; currency: string; receipt: string };
    const order = {
      id: this.newId('order'),
      amount: body.amount,
      currency: body.currency,
      receipt: body.receipt,
    };
    this.orders.set(order.id, order);
    reply(response, 200, { ...order, entity: 'order', status: 'created' });
  }

  private razorpayRefunds(
    request: IncomingMessage,
    response: ServerResponse,
    method: string,
    paymentId: string,
    raw: string,
  ): void {
    if (!this.razorpayAuthorized(request)) {
      return razorpayError(response, 401, 'Authentication failed');
    }
    const payment = this.payments.get(paymentId);
    if (!payment) {
      return razorpayError(response, 400, 'The id provided does not exist');
    }
    if (method === 'GET') {
      return reply(response, 200, {
        entity: 'collection',
        items: this.refundsOf(paymentId).map(toRazorpay),
      });
    }

    const body = JSON.parse(raw) as { amount: number; notes?: { kataar_refund_id?: string } };
    if (this.refundedSoFar(paymentId) + body.amount > payment.amount) {
      return razorpayError(
        response,
        400,
        'The total refund amount is greater than the refund payment amount',
      );
    }
    const refund = this.addRefund(
      paymentId,
      body.amount,
      body.notes?.kataar_refund_id ?? '',
      'pending',
      'rfnd',
    );
    this.answerRefund(response, toRazorpay(refund));
  }

  private answerRefund(response: ServerResponse, answer: object): void {
    if (this.loseRefundAnswers === 0) {
      return reply(response, 200, answer);
    }
    this.loseRefundAnswers--;
    reply(response, 200, {});
  }

  private razorpayAccounts(
    request: IncomingMessage,
    response: ServerResponse,
    method: string,
    path: string,
    raw: string,
  ): void {
    if (!this.razorpayAuthorized(request)) {
      return razorpayError(response, 401, 'Authentication failed');
    }
    if (method === 'POST') {
      const body = JSON.parse(raw) as LinkedAccount['details'] & { reference_id: string };
      if (
        [...this.linkedAccounts.values()].some(({ reference }) => reference === body.reference_id)
      ) {
        return razorpayError(response, 400, 'An account with this reference_id already exists');
      }
      const account: LinkedAccount = {
        id: this.newId('acc'),
        productId: this.newId('acc_prd'),
        reference: body.reference_id,
        activation: this.activation,
        details: body,
      };
      this.linkedAccounts.set(account.id, account);
      return reply(response, 200, {
        id: account.id,
        entity: 'linked_account',
        status: 'created',
        product_config: product(account),
      });
    }
    const account = this.mustFind(this.linkedAccounts, path.split('/')[3] ?? '');
    if (method === 'PATCH') {
      Object.assign(account.details, JSON.parse(raw));
    }
    reply(response, 200, product(account));
  }

  private razorpayTransfers(
    request: IncomingMessage,
    response: ServerResponse,
    method: string,
    url: URL,
    raw: string,
  ): void {
    if (!this.razorpayAuthorized(request)) {
      return razorpayError(response, 401, 'Authentication failed');
    }
    if (method === 'POST') {
      if (this.refuseTransfers) {
        return razorpayError(response, 400, this.refuseTransfers);
      }
      const key = String(request.headers['x-transfer-idempotency']);
      const before = this.transferReplies.get(key);
      if (before) {
        return reply(response, 200, shown(this.mustFind(this.transfers, before)));
      }
      const { account, amount, currency, notes } = JSON.parse(raw) as Pick<
        Transfer,
        'account' | 'amount' | 'currency' | 'notes'
      >;
      if (!this.linkedAccounts.has(account)) {
        return razorpayError(response, 400, 'The account does not exist');
      }
      const transfer: Transfer = {
        id: this.newId('trf'),
        account,
        amount,
        currency,
        notes,
        status: 'processed',
        utr: null,
        createdAt: nowSeconds(),
      };
      this.transfers.set(transfer.id, transfer);
      this.transferReplies.set(key, transfer.id);
      if (this.loseTransferAnswers > 0) {
        this.loseTransferAnswers--;
        return razorpayError(response, 502, 'Bad gateway');
      }
      return reply(response, 200, shown(transfer));
    }
    const [, , , id] = url.pathname.split('/');
    if (id) {
      return reply(response, 200, shown(this.mustFind(this.transfers, id)));
    }
    const query = url.searchParams;
    const settled = query.get('recipient_settlement_id');
    const skip = Number(query.get('skip') ?? 0),
      count = Number(query.get('count') ?? 10);
    const items = [...this.transfers.values()]
      .filter((transfer) =>
        settled
          ? settlement(transfer) === settled
          : transfer.createdAt >= Number(query.get('from')),
      )
      .slice(skip, skip + count)
      .map((transfer) => ({
        ...shown(transfer),
        ...(settled && {
          recipient_settlement: { id: settled, status: 'processed', utr: transfer.utr },
        }),
      }));
    reply(response, 200, { entity: 'collection', count: items.length, items });
  }

  /** Forgets which transfers were asked for, as Razorpay may after a while. */
  forgetTransferKeys(): void {
    this.transferReplies.clear();
  }

  /** Razorpay lists by creation time, inclusive, paged by count and skip. */
  private razorpayListPayments(
    request: IncomingMessage,
    response: ServerResponse,
    query: URLSearchParams,
  ): void {
    if (!this.razorpayAuthorized(request)) {
      return razorpayError(response, 401, 'Authentication failed');
    }
    const from = Number(query.get('from')),
      to = Number(query.get('to'));
    const skip = Number(query.get('skip') ?? 0),
      count = Number(query.get('count') ?? 10);
    const items = [...this.payments.values()]
      .filter(
        (payment) =>
          payment.provider === 'razorpay' && payment.createdAt >= from && payment.createdAt <= to,
      )
      .slice(skip, skip + count)
      .map((payment) => ({
        id: payment.id,
        entity: 'payment',
        order_id: payment.orderRef,
        amount: payment.amount,
        currency: payment.currency,
        status: 'captured',
      }));
    reply(response, 200, { entity: 'collection', count: items.length, items });
  }

  /** Stripe lists events newest first, paged by `starting_after`. Only `payment_intent.succeeded` is faked. */
  private stripeListSucceededEvents(
    request: IncomingMessage,
    response: ServerResponse,
    query: URLSearchParams,
  ): void {
    if (request.headers.authorization !== `Bearer ${FAKE_STRIPE.secretKey}`) {
      return stripeError(response, 401, 'Invalid API Key provided');
    }
    if (query.get('type') !== 'payment_intent.succeeded') {
      return stripeError(response, 400, 'Only payment_intent.succeeded events are faked');
    }
    const from = Number(query.get('created[gte]')),
      before = Number(query.get('created[lt]'));
    const limit = Number(query.get('limit') ?? 10);
    const events = [...this.payments.values()]
      .filter(
        (payment) =>
          payment.provider === 'stripe' && payment.createdAt >= from && payment.createdAt < before,
      )
      .toReversed()
      .map((payment) => ({
        id: `evt_for_${payment.id}`,
        object: 'event',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: payment.id,
            object: 'payment_intent',
            amount_received: payment.amount,
            currency: payment.currency,
            status: 'succeeded',
          },
        },
      }));
    const after = query.get('starting_after');
    const start = after ? events.findIndex((event) => event.id === after) + 1 : 0;
    reply(response, 200, {
      object: 'list',
      data: events.slice(start, start + limit),
      has_more: start + limit < events.length,
    });
  }

  private stripeCreateIntent(
    request: IncomingMessage,
    response: ServerResponse,
    raw: string,
  ): void {
    if (request.headers.authorization !== `Bearer ${FAKE_STRIPE.secretKey}`) {
      return stripeError(response, 401, 'Invalid API Key provided');
    }
    const replay = this.stripeReplay(request);
    if (replay) {
      return reply(response, 200, replay);
    }

    const form = new URLSearchParams(raw);
    const intent = {
      id: this.newId('pi'),
      amount: Number(form.get('amount')),
      currency: form.get('currency') ?? '',
      receipt: '',
    };
    this.orders.set(intent.id, intent);
    const body = {
      id: intent.id,
      object: 'payment_intent',
      amount: intent.amount,
      currency: intent.currency,
      client_secret: `${intent.id}_secret_fake`,
      status: 'requires_payment_method',
    };
    this.rememberStripeReply(request, body);
    reply(response, 200, body);
  }

  private stripeCreateRefund(
    request: IncomingMessage,
    response: ServerResponse,
    raw: string,
  ): void {
    if (request.headers.authorization !== `Bearer ${FAKE_STRIPE.secretKey}`) {
      return stripeError(response, 401, 'Invalid API Key provided');
    }
    const replay = this.stripeReplay(request);
    if (replay) {
      return reply(response, 200, replay);
    }

    const form = new URLSearchParams(raw);
    const paymentId = form.get('payment_intent') ?? '';
    const payment = this.payments.get(paymentId);
    if (!payment) {
      return stripeError(response, 400, `No such payment_intent: '${paymentId}'`);
    }
    const amount = Number(form.get('amount'));
    if (this.refundedSoFar(paymentId) + amount > payment.amount) {
      return stripeError(
        response,
        400,
        `Refund amount (${amount}) is greater than unrefunded amount on charge`,
      );
    }
    const refund = this.addRefund(
      paymentId,
      amount,
      form.get('metadata[kataar_refund_id]') ?? '',
      'succeeded',
      're',
    );
    const body = stripeRefund(refund);
    this.rememberStripeReply(request, body);
    this.answerRefund(response, body);
  }

  /** Stripe returns the first response again for a repeated Idempotency-Key. */
  private stripeReplay(request: IncomingMessage): object | undefined {
    const key = request.headers['idempotency-key'];
    return typeof key === 'string' ? this.stripeReplies.get(key) : undefined;
  }

  private rememberStripeReply(request: IncomingMessage, body: object): void {
    const key = request.headers['idempotency-key'];
    if (typeof key === 'string') {
      this.stripeReplies.set(key, body);
    }
  }

  // Signing, exactly as each provider documents it.

  private razorpayEvent(
    event: string,
    entityName: 'payment' | 'refund',
    entity: object,
  ): WebhookDelivery {
    const eventId = this.newId('evt');
    const body = JSON.stringify({
      entity: 'event',
      event,
      contains: [entityName],
      payload: { [entityName]: { entity } },
    });
    const signature = createHmac('sha256', FAKE_RAZORPAY.webhookSecret).update(body).digest('hex');
    return {
      provider: 'razorpay',
      body,
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': eventId,
      },
    };
  }

  private stripeEvent(type: string, object: object, signedAt = new Date()): WebhookDelivery {
    return this.signStripe(
      JSON.stringify({ id: this.newId('evt'), object: 'event', type, data: { object } }),
      signedAt,
    );
  }

  private signStripe(body: string, signedAt: Date): WebhookDelivery {
    const timestamp = Math.floor(signedAt.getTime() / 1000);
    const v1 = createHmac('sha256', FAKE_STRIPE.webhookSecret)
      .update(`${timestamp}.${body}`)
      .digest('hex');
    return {
      provider: 'stripe',
      body,
      headers: {
        'content-type': 'application/json',
        'stripe-signature': `t=${timestamp},v1=${v1}`,
      },
    };
  }

  private addRazorpayPayment(orderRef: string, amount: number, currency: string): Payment {
    const payment = {
      id: this.newId('pay'),
      orderRef,
      amount,
      currency,
      provider: 'razorpay' as const,
      createdAt: nowSeconds(),
    };
    this.payments.set(payment.id, payment);
    return payment;
  }

  private addRefund(
    paymentId: string,
    amount: number,
    ourRefundId: string,
    status: string,
    prefix: string,
  ): Refund {
    const refund = { id: this.newId(prefix), paymentId, amount, ourRefundId, status };
    this.refunds.set(refund.id, refund);
    return refund;
  }

  private refundedSoFar(paymentId: string): number {
    return this.refundsOf(paymentId).reduce(
      (sum, refund) => sum + (refund.status === 'failed' ? 0 : refund.amount),
      0,
    );
  }

  /** Unique across fakes and runs, as the providers' own ids are: test files share one database. */
  private newId(prefix: string): string {
    return `${prefix}_${randomBytes(7).toString('hex')}`;
  }

  private mustFind<T>(map: Map<string, T>, id: string): T {
    const found = map.get(id);
    if (!found) {
      throw new Error(`Fake provider has no ${id}`);
    }
    return found;
  }
}

const stripeRefund = ({ id, paymentId, amount, status, ourRefundId }: Refund) => ({
  id,
  object: 'refund',
  payment_intent: paymentId,
  amount,
  status,
  metadata: { kataar_refund_id: ourRefundId },
});

const product = ({ productId, activation }: LinkedAccount) => ({
  id: productId,
  entity: 'product',
  product_name: 'route',
  activation_status: activation,
});
const settlement = ({ id }: Transfer) => `setl_${id}`;

const shown = (transfer: Transfer) => ({
  id: transfer.id,
  entity: 'transfer',
  status: transfer.status,
  settlement_status: transfer.utr ? 'settled' : 'pending',
  recipient_settlement_id: transfer.utr ? settlement(transfer) : null,
  amount: transfer.amount,
  notes: transfer.notes,
  error: null,
});

const toRazorpay = (refund: Refund) => {
  return {
    id: refund.id,
    entity: 'refund',
    payment_id: refund.paymentId,
    amount: refund.amount,
    status: refund.status,
    notes: { kataar_refund_id: refund.ourRefundId },
  };
};

const readBody = (request: IncomingMessage): Promise<string> => {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
};

const reply = (response: ServerResponse, status: number, body: object): void => {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
};

const razorpayError = (response: ServerResponse, status: number, description: string) =>
  reply(response, status, { error: { code: 'BAD_REQUEST_ERROR', description } });

const stripeError = (response: ServerResponse, status: number, message: string) =>
  reply(response, status, { error: { type: 'invalid_request_error', message } });

const nowSeconds = () => Math.floor(Date.now() / 1000);

// Run directly (`node test/fakes/payment-providers.ts`) for load tests; HOST and PORT choose where it listens.
if (import.meta.main) {
  const fake = await FakePaymentProviders.start(
    Number(process.env.PORT ?? 4600),
    process.env.HOST ?? '127.0.0.1',
  );
  process.stdout.write(`fake payment providers on ${fake.url}\n`);
}
