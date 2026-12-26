import { createHash } from 'node:crypto';
import { getUnixTime } from 'date-fns';
import { z } from 'zod';
import {
  HOUR_SECONDS,
  HTTP_METHOD,
  PAYMENT_PROVIDER,
  PAYOUT_ACCOUNT_STATUS,
  type PayoutAccountStatus,
} from '@kataar/shared';
import { RAZORPAY_ACCOUNT_STATUS, RAZORPAY_STATUS } from '@/modules/payments/constants/razorpay.js';
import { TRANSFER_OUTCOME } from '@/modules/payments/constants/transfers.js';
import {
  LIST_PAGE_SIZE,
  PaymentProviderError,
  retryableError,
} from '@/modules/payments/providers/payment-provider.js';
import { callRazorpay, notesSchema, readNote } from '@/modules/payments/providers/razorpay-api.js';
import type {
  BankAccount,
  LinkedAccount,
  NewLinkedAccount,
  RazorpayCredentials,
  TransferAnswer,
  TransferRequest,
} from '@/modules/payments/types/providers.js';

/** The note that holds our name for a payout. */
const PAYOUT_NOTE = 'kataar_payout_id';
const NO_REASON = 'Razorpay gave no reason';

const productSchema = z.object({ id: z.string(), activation_status: z.string() });
const linkedAccountSchema = z.object({ id: z.string(), product_config: productSchema });
const transferSchema = z.object({
  id: z.string(),
  status: z.string(),
  settlement_status: z.string().nullish(),
  recipient_settlement_id: z.string().nullish(),
  notes: notesSchema.nullish(),
  error: z.object({ description: z.string().nullish() }).nullish(),
});
type Transfer = z.infer<typeof transferSchema>;
const transferListSchema = z.object({ items: z.array(transferSchema) });
const settledTransfersSchema = z.object({
  items: z.array(
    z.object({
      recipient_settlement: z.object({ status: z.string(), utr: z.string().nullish() }).nullish(),
    }),
  ),
});

/** Razorpay Route: an organizer's linked account, and transfers to it from the money Razorpay holds for us. */
// ponytail: a class without an interface, because Stripe does not offer this to platforms in India. Give it one with
// the second provider.
export class RazorpayRoute {
  constructor(private readonly config: RazorpayCredentials) {}

  async createAccount({
    reference,
    legalName,
    businessType,
    pan,
    ...bank
  }: NewLinkedAccount): Promise<LinkedAccount> {
    const body = {
      type: 'route',
      tnc_accepted: true,
      reference_id: reference,
      legal_business_name: legalName,
      business_type: businessType,
      legal_info: { pan },
      settlement_accounts: toSettlementAccounts(bank),
    };
    // The same details asked for again answer with the same account; corrected ones are a new question.
    const key = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 36);
    const { id, product_config: product } = await callRazorpay(this.config, linkedAccountSchema, {
      method: HTTP_METHOD.POST,
      path: '/v2/accounts',
      body,
      headers: { 'idempotency-key': key },
    });
    return {
      accountId: id,
      productId: product.id,
      status: toAccountStatus(product.activation_status),
    };
  }

  async changeBank(
    { accountId, productId }: Pick<LinkedAccount, 'accountId' | 'productId'>,
    bank: BankAccount,
  ): Promise<PayoutAccountStatus> {
    const product = await callRazorpay(this.config, productSchema, {
      method: HTTP_METHOD.PATCH,
      path: toProductPath(accountId, productId),
      body: { tnc_accepted: true, settlement_accounts: toSettlementAccounts(bank) },
    });
    return toAccountStatus(product.activation_status);
  }

  async accountStatus({
    accountId,
    productId,
  }: Pick<LinkedAccount, 'accountId' | 'productId'>): Promise<PayoutAccountStatus> {
    const product = await callRazorpay(this.config, productSchema, {
      method: HTTP_METHOD.GET,
      path: toProductPath(accountId, productId),
    });
    return toAccountStatus(product.activation_status);
  }

  /**
   * Sends a payout. Razorpay's idempotency key guards against two tries at once, but how long it is remembered is not
   * documented, so an earlier try is looked for first. Throws while the outcome is not known.
   */
  async transfer(request: TransferRequest): Promise<TransferAnswer> {
    const earlier = await this.findTransfer(request);
    if (earlier) {
      return toTransferAnswer(earlier);
    }
    let created: Transfer;
    try {
      created = await this.createTransfer(request);
    } catch (error) {
      // Only an answer that says no is a refusal. Anything unclear may have moved the money.
      if (error instanceof PaymentProviderError && !error.retryable) {
        return { outcome: TRANSFER_OUTCOME.REFUSED, reason: error.reason ?? NO_REASON };
      }
      throw error;
    }
    return toTransferAnswer(created);
  }

  private async findTransfer({ payoutId, since }: TransferRequest): Promise<Transfer | undefined> {
    // An hour of slack: Razorpay's clock is not ours.
    const from = getUnixTime(since) - HOUR_SECONDS;
    for (let skip = 0; ; skip += LIST_PAGE_SIZE) {
      const query = new URLSearchParams({
        from: String(from),
        count: String(LIST_PAGE_SIZE),
        skip: String(skip),
      });
      const { items } = await callRazorpay(this.config, transferListSchema, {
        method: HTTP_METHOD.GET,
        path: `/v1/transfers?${query}`,
      });
      const transfer = items.find(({ notes }) => readNote(notes, PAYOUT_NOTE) === payoutId);
      const isLastPage = items.length < LIST_PAGE_SIZE;
      if (transfer || isLastPage) {
        return transfer;
      }
    }
  }

  private createTransfer(request: TransferRequest): Promise<Transfer> {
    return callRazorpay(this.config, transferSchema, {
      method: HTTP_METHOD.POST,
      path: '/v1/transfers',
      body: {
        account: request.accountId,
        amount: request.amountMinor,
        currency: request.currency,
        notes: { [PAYOUT_NOTE]: request.payoutId },
      },
      headers: { 'x-transfer-idempotency': request.payoutId },
    });
  }

  /** The bank's reference once the money has reached the bank account, or null while it is on its way. */
  async findBankReference(transferId: string): Promise<string | null> {
    const { settlement_status: status, recipient_settlement_id: settlementId } = await callRazorpay(
      this.config,
      transferSchema,
      { method: HTTP_METHOD.GET, path: `/v1/transfers/${encodeURIComponent(transferId)}` },
    );
    if (status !== RAZORPAY_STATUS.SETTLED || !settlementId) {
      return null;
    }

    const query = new URLSearchParams({
      recipient_settlement_id: settlementId,
      'expand[]': 'recipient_settlement',
      count: '1',
    });
    const { items } = await callRazorpay(this.config, settledTransfersSchema, {
      method: HTTP_METHOD.GET,
      path: `/v1/transfers?${query}`,
    });
    const settlement = items[0]?.recipient_settlement;
    if (settlement?.status !== RAZORPAY_STATUS.PROCESSED) {
      return null;
    }
    return settlement.utr ?? null;
  }
}

const toProductPath = (accountId: string, productId: string) =>
  `/v2/accounts/${encodeURIComponent(accountId)}/products/${encodeURIComponent(productId)}`;

const toSettlementAccounts = ({ holderName, accountNumber, ifsc }: BankAccount) => [
  {
    method: 'bank_account',
    bank_account: {
      account_number: accountNumber,
      beneficiary_name: holderName,
      code_type: 'ifsc',
      code: ifsc,
      currency: 'INR',
      is_default: true,
    },
  },
];

const toAccountStatus = (activation: string): PayoutAccountStatus => {
  switch (activation) {
    case RAZORPAY_ACCOUNT_STATUS.ACTIVATED:
      return PAYOUT_ACCOUNT_STATUS.ACTIVE;
    case RAZORPAY_ACCOUNT_STATUS.REQUESTED:
    case RAZORPAY_ACCOUNT_STATUS.UNDER_REVIEW:
      return PAYOUT_ACCOUNT_STATUS.CHECKING;
    // needs_clarification, suspended, and anything Razorpay adds: never pay on a status we do not know.
    default:
      return PAYOUT_ACCOUNT_STATUS.NEEDS_ATTENTION;
  }
};

const toTransferAnswer = ({ id, status, error }: Transfer): TransferAnswer => {
  switch (status) {
    case RAZORPAY_STATUS.PROCESSED:
      return { outcome: TRANSFER_OUTCOME.SENT, transferId: id };
    case RAZORPAY_STATUS.FAILED:
      return { outcome: TRANSFER_OUTCOME.REFUSED, reason: error?.description ?? NO_REASON };
    default:
      throw retryableError(PAYMENT_PROVIDER.RAZORPAY, `Razorpay transfer ${id} is ${status}`);
  }
};
