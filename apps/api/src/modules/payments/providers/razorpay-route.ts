import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  type BusinessType,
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
  readResponse,
} from '@/modules/payments/providers/payment-provider.js';
import {
  callRazorpay,
  type RazorpayCredentials,
  unixSeconds,
} from '@/modules/payments/providers/razorpay-api.js';

export interface BankAccount {
  holderName: string;
  accountNumber: string;
  ifsc: string;
}

export interface NewLinkedAccount extends BankAccount {
  /** Ours: Razorpay keeps one account per reference. */
  reference: string;
  legalName: string;
  businessType: BusinessType;
  pan: string;
}

export interface LinkedAccount {
  accountId: string;
  productId: string;
  status: PayoutAccountStatus;
}

export interface TransferRequest {
  /** Names this payout at Razorpay: asking again under the same name never pays twice. */
  payoutId: string;
  accountId: string;
  amountMinor: number;
  currency: string;
  /** When the payout was written down: no transfer of it can be older. */
  since: Date;
}

export type TransferAnswer =
  | { outcome: typeof TRANSFER_OUTCOME.SENT; transferId: string }
  | { outcome: typeof TRANSFER_OUTCOME.REFUSED; reason: string };

const product = z.object({ id: z.string(), activation_status: z.string() });
const linkedAccount = z.object({ id: z.string(), product_config: product });
const transfer = z.object({
  id: z.string(),
  status: z.string(),
  settlement_status: z.string().nullish(),
  recipient_settlement_id: z.string().nullish(),
  // Razorpay sends `notes` as an empty array when there are none.
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullish(),
  error: z.object({ description: z.string().nullish() }).nullish(),
});
type Transfer = z.infer<typeof transfer>;
const transferList = z.object({ items: z.array(transfer) });
const settledTransfers = z.object({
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
      settlement_accounts: settlementAccounts(bank),
    };
    // The same details asked for again answer with the same account; corrected ones are a new question.
    const key = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 36);
    const created = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      linkedAccount,
      await this.call(HTTP_METHOD.POST, '/v2/accounts', body, { 'idempotency-key': key }),
    );
    return {
      accountId: created.id,
      productId: created.product_config.id,
      status: accountStatus(created.product_config.activation_status),
    };
  }

  async changeBank(
    { accountId, productId }: Pick<LinkedAccount, 'accountId' | 'productId'>,
    bank: BankAccount,
  ): Promise<PayoutAccountStatus> {
    const body = { tnc_accepted: true, settlement_accounts: settlementAccounts(bank) };
    return accountStatus(
      readResponse(
        PAYMENT_PROVIDER.RAZORPAY,
        product,
        await this.call(HTTP_METHOD.PATCH, productPath(accountId, productId), body),
      ).activation_status,
    );
  }

  async accountStatus({
    accountId,
    productId,
  }: Pick<LinkedAccount, 'accountId' | 'productId'>): Promise<PayoutAccountStatus> {
    return accountStatus(
      readResponse(
        PAYMENT_PROVIDER.RAZORPAY,
        product,
        await this.call(HTTP_METHOD.GET, productPath(accountId, productId)),
      ).activation_status,
    );
  }

  /**
   * Sends a payout. Razorpay's idempotency key guards against two tries at once, but how long it is remembered is not
   * documented, so an earlier try is looked for first. Throws while the outcome is not known.
   */
  async transfer(request: TransferRequest): Promise<TransferAnswer> {
    let found = await this.findTransfer(request);
    if (!found) {
      try {
        found = readResponse(
          PAYMENT_PROVIDER.RAZORPAY,
          transfer,
          await this.call(
            HTTP_METHOD.POST,
            '/v1/transfers',
            {
              account: request.accountId,
              amount: request.amountMinor,
              currency: request.currency,
              notes: { kataar_payout_id: request.payoutId },
            },
            { 'x-transfer-idempotency': request.payoutId },
          ),
        );
      } catch (error) {
        // Only an answer that says no is a refusal. Anything unclear may have moved the money.
        if (error instanceof PaymentProviderError && !error.retryable) {
          return {
            outcome: TRANSFER_OUTCOME.REFUSED,
            reason: error.reason ?? 'Razorpay gave no reason',
          };
        }
        throw error;
      }
    }
    switch (found.status) {
      case RAZORPAY_STATUS.PROCESSED:
        return { outcome: TRANSFER_OUTCOME.SENT, transferId: found.id };
      case RAZORPAY_STATUS.FAILED:
        return {
          outcome: TRANSFER_OUTCOME.REFUSED,
          reason: found.error?.description ?? 'Razorpay gave no reason',
        };
      default:
        throw new PaymentProviderError(
          PAYMENT_PROVIDER.RAZORPAY,
          undefined,
          true,
          `Razorpay transfer ${found.id} is ${found.status}`,
        );
    }
  }

  /** The bank's reference once the money has reached the bank account, or null while it is on its way. */
  async bankReference(transferId: string): Promise<string | null> {
    const { settlement_status: status, recipient_settlement_id: settlementId } = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      transfer,
      await this.call(HTTP_METHOD.GET, `/v1/transfers/${encodeURIComponent(transferId)}`),
    );
    if (status !== RAZORPAY_STATUS.SETTLED || !settlementId) {
      return null;
    }
    const query = new URLSearchParams({
      recipient_settlement_id: settlementId,
      'expand[]': 'recipient_settlement',
      count: '1',
    });
    const [settled] = readResponse(
      PAYMENT_PROVIDER.RAZORPAY,
      settledTransfers,
      await this.call(HTTP_METHOD.GET, `/v1/transfers?${query}`),
    ).items;
    return settled?.recipient_settlement?.status === RAZORPAY_STATUS.PROCESSED
      ? (settled.recipient_settlement.utr ?? null)
      : null;
  }

  private async findTransfer({ payoutId, since }: TransferRequest): Promise<Transfer | undefined> {
    // An hour of slack: Razorpay's clock is not ours.
    const from = unixSeconds(since) - 3600;
    for (let skip = 0; ; skip += LIST_PAGE_SIZE) {
      const query = new URLSearchParams({
        from: String(from),
        count: String(LIST_PAGE_SIZE),
        skip: String(skip),
      });
      const { items } = readResponse(
        PAYMENT_PROVIDER.RAZORPAY,
        transferList,
        await this.call(HTTP_METHOD.GET, `/v1/transfers?${query}`),
      );
      const found = items.find(
        ({ notes }) => notes && !Array.isArray(notes) && notes.kataar_payout_id === payoutId,
      );
      if (found || items.length < LIST_PAGE_SIZE) {
        return found;
      }
    }
  }

  private call(
    method: typeof HTTP_METHOD.GET | typeof HTTP_METHOD.POST | typeof HTTP_METHOD.PATCH,
    path: string,
    body?: object,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    return callRazorpay(this.config, method, path, body, headers);
  }
}

const productPath = (accountId: string, productId: string) =>
  `/v2/accounts/${encodeURIComponent(accountId)}/products/${encodeURIComponent(productId)}`;

const settlementAccounts = ({ holderName, accountNumber, ifsc }: BankAccount) => [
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

const accountStatus = (activation: string): PayoutAccountStatus => {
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
