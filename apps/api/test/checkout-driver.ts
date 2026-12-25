import { vi } from 'vitest';
import type { Env } from '@/config/env.js';
import { EventRefundsService } from '@/modules/checkout/services/event-refunds.service.js';
import { ReconciliationService } from '@/modules/checkout/services/reconciliation.service.js';
import {
  FAKE_RAZORPAY,
  FAKE_STRIPE,
  FakePaymentProviders,
  type WebhookDelivery,
} from '@test/fakes/payment-providers.js';
import { type PublishedEvent, publishedEvent, smallTheatre } from '@test/fixtures.js';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  type TestApp,
} from '@test/support.js';

// Drives checkouts end to end for the checkout and chaos suites: the organizer's API calls, the buyer paying at the
// fake provider, and the provider's webhooks.

export interface Checkout {
  id: string;
  holdId: string;
  provider: 'razorpay' | 'stripe';
  status: string;
  amountMinor: number;
  currency: string;
  expiresAt: string;
  clientParams: Record<string, string> | null;
  bookingId: string | null;
  failureReason: string | null;
  refunds: { id: string; reason: string; status: string; amountMinor: number }[];
}

export type ProviderName = Checkout['provider'];

/** smallTheatre events use the default hold time. */
export const HOLD_TTL_SECONDS = 480;

/** Env for an API that pays through the fake. */
export const fakeProviderEnv = (fake: FakePaymentProviders): Partial<Env> => ({
  RAZORPAY_API_URL: fake.url,
  RAZORPAY_KEY_ID: FAKE_RAZORPAY.keyId,
  RAZORPAY_KEY_SECRET: FAKE_RAZORPAY.keySecret,
  RAZORPAY_WEBHOOK_SECRET: FAKE_RAZORPAY.webhookSecret,
  STRIPE_API_URL: fake.url,
  STRIPE_SECRET_KEY: FAKE_STRIPE.secretKey,
  STRIPE_WEBHOOK_SECRET: FAKE_STRIPE.webhookSecret,
});

export const orderRefOf = (checkout: Checkout) =>
  checkout.clientParams?.orderId ?? checkout.clientParams?.clientSecret?.split('_secret_')[0] ?? '';

/** Ledger balances per account for the entries recorded against these references (checkout or refund ids). */
export const ledgerFor = async (...referenceIds: string[]): Promise<Record<string, number>> => {
  const rows = await ownerQuery<{ account: string; balance: string }>(
    `select line.account, sum(line.amount_minor) as balance from ledger_lines line
     join journal_entries entry on entry.id = line.entry_id
     where entry.reference_id = any($1::uuid[]) group by line.account`,
    [referenceIds],
  );
  return Object.fromEntries(rows.map((row) => [row.account, Number(row.balance)]));
};

export const entriesFor = async (referenceId: string) =>
  (
    await ownerQuery<{ kind: string }>(
      'select kind from journal_entries where reference_id = $1 order by created_at, id',
      [referenceId],
    )
  ).map((row) => row.kind);

/** Reads until `done` holds, or `within` ms have passed, and returns the last value read. */
export const eventually = async <T>(
  read: () => T | Promise<T>,
  done: (value: T) => boolean = Boolean,
  within = 15_000,
): Promise<T> => {
  const deadline = Date.now() + within;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() > deadline) {
      return value;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

/**
 * The daily check, which finds the cancelled events of everybody. Here only those of one organization: test files share a database, and
 * each has a payment provider of its own that knows nothing of the others' orders.
 */
export const reconcileFor = async (
  { orgId }: Pick<Organizer, 'orgId'>,
  { app }: TestApp,
): Promise<void> => {
  const refunds = app.get(EventRefundsService);
  const everybodys = refunds.loadCancelledSince.bind(refunds);
  const found = vi
    .spyOn(refunds, 'loadCancelledSince')
    .mockImplementation(async (since) =>
      (await everybodys(since)).filter((event) => event.orgId === orgId),
    );
  try {
    await app.get(ReconciliationService).runNow();
  } finally {
    found.mockRestore();
  }
};

export class CheckoutDriver {
  constructor(
    private readonly testApp: TestApp,
    private readonly organizer: Organizer,
    private readonly fake: FakePaymentProviders,
  ) {}

  theatre = () => publishedEvent(this.organizer.api, smallTheatre);

  heldSeats = async (
    event: PublishedEvent,
    count = 2,
  ): Promise<{ id: string; totalMinor: number; bookingFeeMinor: number; seatIds: string[] }> => {
    const stalls = event.venue.sections[0]?.id ?? '';
    const seats = (
      await this.organizer.api('GET', `/v1/events/${event.event.id}/seats?sectionId=${stalls}`)
    ).json<{
      seats: { seatId: string; available: boolean }[];
    }>();
    const seatIds = seats.seats
      .filter((seat) => seat.available)
      .slice(0, count)
      .map((seat) => seat.seatId);
    const hold = await this.organizer.api('POST', `/v1/events/${event.event.id}/holds`, {
      seatIds,
    });
    if (hold.statusCode !== 201) {
      throw new Error(`Hold refused: ${hold.statusCode} ${hold.body}`);
    }
    return hold.json();
  };

  startCheckout = (holdId: string, provider: string) =>
    this.organizer.api('POST', `/v1/holds/${holdId}/checkout`, { provider });

  /** A checkout awaiting payment for two seats of a new event (or of `event`). */
  openCheckout = async (provider: ProviderName = 'razorpay', event?: PublishedEvent) => {
    const onSale = event ?? (await this.theatre());
    const hold = await this.heldSeats(onSale);
    const res = await this.startCheckout(hold.id, provider);
    const checkout = res.json<Checkout>();
    if (res.statusCode !== 201 || checkout.status !== 'awaiting_payment') {
      throw new Error(`Checkout not opened: ${res.statusCode} ${res.body}`);
    }
    return { event: onSale, hold, checkout, orderRef: orderRefOf(checkout) };
  };

  /** The buyer pays now (by the app's clock, which tests move forward); returns the provider's webhook. */
  buyerPays = (checkout: Checkout, orderRef = orderRefOf(checkout)): WebhookDelivery =>
    checkout.provider === 'razorpay'
      ? this.fake.razorpayPays(orderRef)
      : this.fake.stripePays(orderRef, this.testApp.clock.now());

  deliver = (delivery: WebhookDelivery) =>
    this.testApp.http.inject({
      method: 'POST',
      url: `/v1/webhooks/${delivery.provider}`,
      payload: delivery.body,
      headers: delivery.headers,
    });

  getCheckout = async (id: string) =>
    (await this.organizer.api('GET', `/v1/checkouts/${id}`)).json<Checkout>();

  /** Refunds run in the background: polls until the checkout satisfies `done`. */
  settled = (id: string, done: (checkout: Checkout) => boolean) =>
    eventually(() => this.getCheckout(id), done);

  /** A checkout paid and completed through `provider`. */
  soldCheckout = async (provider: ProviderName = 'stripe') => {
    const opened = await this.openCheckout(provider);
    await this.deliver(this.buyerPays(opened.checkout, opened.orderRef));
    const checkout = await this.settled(
      opened.checkout.id,
      (current) => current.status === 'completed',
    );
    return { ...opened, checkout, paymentId: this.paymentIdsOf(opened.orderRef)[0] ?? '' };
  };

  refund = (checkoutId: string) => this.organizer.api('POST', `/v1/checkouts/${checkoutId}/refund`);

  /** Every payment the buyer made for this order at the fake provider. */
  paymentIdsOf = (orderRef: string) =>
    [...this.fake.payments.values()]
      .filter((paid) => paid.orderRef === orderRef)
      .map((paid) => paid.id);

  availableIn = async (eventId: string) =>
    (await this.organizer.api('GET', `/v1/events/${eventId}/availability`))
      .json<{ sections: { available: number; kind: string }[] }>()
      .sections.find((section) => section.kind === 'reserved')?.available;
}

export interface TestStore {
  t: TestApp;
  organizer: Organizer;
  driver: CheckoutDriver;
  fake: FakePaymentProviders;
  /** The store's route prefix. */
  store: string;
  close(): Promise<void>;
}

/** The API with a new organizer's store, taking payments through the fake providers. */
export const openTestStore = async (name: string): Promise<TestStore> => {
  const fake = await FakePaymentProviders.start();
  const t = await createTestApp([], fakeProviderEnv(fake));
  const organizer = await createOrganizer(t, name);
  const close = async () => {
    await t.app.close();
    await fake.close();
  };
  return {
    t,
    organizer,
    fake,
    driver: new CheckoutDriver(t, organizer, fake),
    store: `/v1/store/${organizer.slug}`,
    close,
  };
};
