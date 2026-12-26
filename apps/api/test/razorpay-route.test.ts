import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RazorpayRoute } from '@/modules/payments/providers/razorpay-route.js';
import { FAKE_RAZORPAY, FakePaymentProviders } from '@test/fakes/payment-providers.js';

const bank = { holderName: 'Indie Nights', accountNumber: '50100012345678', ifsc: 'HDFC0001234' };
const business = { legalName: 'Indie Nights LLP', businessType: 'llp', pan: 'ABCDE1234F' } as const;

describe('Razorpay Route', () => {
  let fake: FakePaymentProviders;
  let route: RazorpayRoute;
  let accountId: string;

  beforeAll(async () => {
    fake = await FakePaymentProviders.start();
    route = new RazorpayRoute({ apiUrl: fake.url, ...FAKE_RAZORPAY });
    ({ accountId } = await route.createAccount({ reference: randomUUID(), ...business, ...bank }));
  });
  afterAll(() => fake.close());

  const payout = () => ({
    payoutId: randomUUID(),
    accountId,
    amountMinor: 500_00,
    currency: 'INR',
    since: new Date(),
  });
  const madeFor = (payoutId: string) =>
    [...fake.transfers.values()].filter(({ notes }) => notes.kataar_payout_id === payoutId);

  it.each([
    ['activated', 'active'],
    ['requested', 'checking'],
    ['under_review', 'checking'],
    ['needs_clarification', 'needs_attention'],
    ['suspended', 'needs_attention'],
    ['something new', 'needs_attention'],
  ])('reads an account that is %s as %s', async (activation, status) => {
    fake.activation = activation;
    const account = await route.createAccount({ reference: randomUUID(), ...business, ...bank });
    fake.activation = 'activated';
    expect([account.status, await route.accountStatus(account)]).toEqual([status, status]);
  });

  it('never pays twice when an answer is lost, even after Razorpay forgot the first request', async () => {
    const request = payout();
    fake.loseTransferAnswers = 1;
    await expect(route.transfer(request)).rejects.toMatchObject({ retryable: true });
    fake.forgetTransferKeys();

    expect(await route.transfer(request)).toMatchObject({ outcome: 'sent' });
    expect(madeFor(request.payoutId)).toHaveLength(1);
  });

  it('finds an earlier transfer behind many others', async () => {
    const request = payout();
    await route.transfer(request);
    for (let i = 0; i < 120; i++) {
      await route.transfer(payout());
    }
    fake.forgetTransferKeys();
    // Put it last, on the second page
    const [first] = madeFor(request.payoutId);
    fake.transfers.delete(first!.id);
    fake.transfers.set(first!.id, first!);

    expect(await route.transfer(request)).toEqual({ outcome: 'sent', transferId: first!.id });
  });

  it('tells a refusal from an answer that says nothing about the money', async () => {
    fake.refuseTransfers = 'Insufficient balance';
    expect(await route.transfer(payout())).toEqual({
      outcome: 'refused',
      reason: 'Insufficient balance',
    });
    fake.refuseTransfers = null;
    for (const status of [409, 429, 500]) {
      fake.failNext(200); // the search answers something unreadable
      await expect(route.transfer(payout())).rejects.toThrow('unexpected response');
      fake.failNext(status);
      await expect(route.transfer(payout())).rejects.toMatchObject({ retryable: true });
    }
  });

  it('keeps asking while a transfer is under way, and takes a failed one for a refusal', async () => {
    const request = payout();
    await route.transfer(request);
    const [made] = madeFor(request.payoutId);
    made!.status = 'pending';
    await expect(route.transfer(request)).rejects.toMatchObject({ retryable: true });
    made!.status = 'failed';
    expect(await route.transfer(request)).toMatchObject({ outcome: 'refused' });
  });

  it('knows the bank reference only once the bank has the money', async () => {
    const answer = await route.transfer(payout());
    if (answer.outcome !== 'sent') {
      throw new Error('refused');
    }
    expect(await route.findBankReference(answer.transferId)).toBeNull();
    const utr = fake.bankReceives(answer.transferId);
    expect(await route.findBankReference(answer.transferId)).toBe(utr);
  });
});
