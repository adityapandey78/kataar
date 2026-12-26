# Money

This chapter is about the paisa. Kataar takes money that belongs to three parties: the organizer, Kataar itself and the tax office. It has to know at every moment how much is whose.
The book that says so is the **ledger**, and it lives in the same Postgres as the seats.

## What people see

- **Asha** sees one price from the beginning: ₹517.70 for a ticket that Rang Bhavan sells at ₹500. On the checkout page stands "₹500.00 and a booking fee of ₹17.70, GST included".
- **Rang Bhavan** sees on its money page what it has earned for each event, when it will be paid, and what was paid, with the bank's own reference.
- When an order is given back, Asha gets all of the ₹517.70, and Rang Bhavan's money for that event goes down by its share.

**GST** is India's tax on goods and services. On a fee like ours it is 18%.

## The idea in one picture

```mermaid
flowchart LR
  A["Asha pays ₹517.70"] --> R[Razorpay holds it]
  R --> O["Rang Bhavan: ₹488.20"]
  R --> K["Kataar's fees: ₹25.00"]
  R --> G["GST on those fees: ₹4.50"]
```

₹488.20 + ₹25.00 + ₹4.50 = ₹517.70. Not one paisa is left over, and that is checked twice for every sale.

## How it works, step by step

### 1. Whole numbers only

Every amount is a whole number of the smallest unit: ₹500 is `50000` paise. Computers store numbers like 0.1 slightly wrong in the usual way (`0.1 + 0.2` gives `0.30000000000000004` in JavaScript), and with a million tickets such
mistakes add up. Percentages are worked out in `BigInt`, JavaScript's type for whole numbers of any size. We round in one place for each fee, and always **half up**: 0.5 becomes 1.

Rates are in **basis points**: 100 basis points are 1%, so 2% is `200`.

### 2. What Asha pays on top: the booking fee

3% of the ticket's price, and 18% GST on that. From `packages/shared/src/helpers/booking-fee.ts`:

```ts
export const BOOKING_FEE_BPS = 300;
/** GST on both of Kataar's fees, the buyer's and the organizer's: 18%, as on every online service. */
export const GST_ON_FEES_BPS = 1800;

const BPS = 10_000n;
/** What a rupee of the price costs in fee and GST, out of `WHOLE`. */
const RATE = BigInt(BOOKING_FEE_BPS) * (BPS + BigInt(GST_ON_FEES_BPS));
const WHOLE = BPS * BPS;

// ...
export const bookingFeeOn = (priceMinor: number): number =>
  Number((BigInt(priceMinor) * RATE + WHOLE / 2n) / WHOLE);
```

`RATE / WHOLE` is 3.54%. Adding half of the divisor before a division of whole numbers is the usual trick to round half up. For ₹500: 50,000 × 3.54% = 1,770 paise = **₹17.70**.

It is rounded **once for each ticket**, and three tickets pay three times that. So the prices on the page always add up to what is charged.

### 3. What Rang Bhavan pays: the platform fee

2% of the sale (the setting `PLATFORM_FEE_BPS`, 200 unless somebody changes it), and 18% GST on that. It comes out of the organizer's share. From `apps/api/src/modules/ledger/domain/postings.ts`:

```ts
/** `amount × bps / whole`, rounded half up. */
const percentOf = (amount: bigint, bps: bigint, whole = BPS) => (amount * bps + whole / 2n) / whole;

export const splitSale = (totalMinor: number, feeBps: number): SaleSplit => {
  // ...
  const total = BigInt(totalMinor);
  const fee = percentOf(total, BigInt(feeBps));
  const gst = percentOf(fee, GST_BPS);
  return { feeMinor: Number(fee), gstMinor: Number(gst), payableMinor: Number(total - fee - gst) };
};
```

Look at the last line. The organizer's part is not calculated as a percentage. It is **what is left**. So the three parts always add up to the whole. If all three were rounded, they could miss it by a paisa.

### 4. The worked example: one ticket for ₹500

| What | Calculation | Paise | Rupees |
|---|---|---|---|
| Price | | 50,000 | ₹500.00 |
| Booking fee with GST | 50,000 × 3.54% | 1,770 | ₹17.70 |
| **Asha pays** | | **51,770** | **₹517.70** |
| Kataar's fee from Rang Bhavan | 50,000 × 2% | 1,000 | ₹10.00 |
| GST on it | 1,000 × 18% | 180 | ₹1.80 |
| **Rang Bhavan gets** | 50,000 − 1,000 − 180 | **48,820** | **₹488.20** |
| GST inside the booking fee | 1,770 × 1,800 ÷ 11,800 | 270 | ₹2.70 |
| Kataar's part of the booking fee | 1,770 − 270 | 1,500 | ₹15.00 |

And three more, where the rounding shows:

| Sale | Booking fee | Kataar's fee | GST on it | Organizer gets |
|---|---|---|---|---|
| 1 ticket for ₹399 | ₹14.12 (exact: 14.1246) | ₹7.98 | ₹1.44 (exact: 1.4364) | ₹389.58 |
| 3 tickets for ₹399 in one order | 3 × ₹14.12 = ₹42.36 | ₹23.94 | ₹4.31 (exact: 4.3092) | ₹1,168.75 |
| 1 ticket for ₹2,500 | ₹88.50 | ₹50.00 | ₹9.00 | ₹2,441.00 |

### 5. The ledger: every movement has two sides

**Double-entry bookkeeping** is more than 500 years old. Each movement of money is one **entry** with at least two **lines**, and the lines add up to zero. If some account gets something, another one gives it. So a mistake shows at once: the sum is not zero.

In Kataar a plus means "somebody holds this money for us" and a minus means "we owe this, or it is ours to keep". Asha's payment makes two entries, in the same transaction that sells her the seat:

| Entry | Account | Paise |
|---|---|---|
| `sale` | `gateway_clearing`: what Razorpay holds for us | +50,000 |
| | `organizer_payable`: what we owe Rang Bhavan | −48,820 |
| | `platform_fee_revenue`: Kataar's fee | −1,000 |
| | `gst_payable`: tax on it, owed to the government | −180 |
| `booking_fee` | `gateway_clearing` | +1,770 |
| | `booking_fee_revenue`: Kataar's fee from the buyer | −1,500 |
| | `booking_fee_gst_payable`: tax on it | −270 |

Both add up to 0. The booking fee has an entry of its own, because it is no part of Rang Bhavan's sale. So the organizer's reports and payouts did not have to change when that fee was added later.

`postEntry` in `apps/api/src/modules/ledger/services/ledger.ts` writes an entry. It takes the caller's transaction, so the money and the seat are written together or not at all. It says `false` when this entry exists already, so a repeat changes nothing.

### 6. The database checks the sum itself

`assertBalanced` tests every entry before it is written. And if somebody forgets to call it? Then Postgres refuses. From `apps/api/drizzle/0005_ledger.sql`:

```sql
  SELECT count(*), coalesce(sum(amount_minor), 0) INTO line_count, line_sum
    FROM ledger_lines WHERE entry_id = checked_entry;
  IF line_count < 2 OR line_sum <> 0 THEN
    RAISE EXCEPTION 'journal entry % does not balance (% lines, sum %)', checked_entry, line_count, line_sum
      USING ERRCODE = 'check_violation';
  END IF;
```

This runs in a **deferred constraint trigger**: a check that waits until the commit. It has to wait, because after the first line of an entry the sum is never zero.

The same file has one more line: `REVOKE UPDATE, DELETE, TRUNCATE` for the API's role. The API can add to the ledger and read it. It **cannot** change or delete what is there, also not by accident. A mistake is put right with a new entry
that turns the old one around, and both stay in the book.

### 7. A refund: the same lines backwards

Rang Bhavan gives the order back. First Asha is owed the money, then Razorpay sends it:

| Entry | `refunds_payable` | `gateway_clearing` | `organizer_payable` | Kataar's fees | GST |
|---|---|---|---|---|---|
| `sale` and `booking_fee` (before) | | +51,770 | −48,820 | −2,500 | −450 |
| `sale_reversal` and `booking_fee_reversal` | −51,770 | | +48,820 | +2,500 | +450 |
| `refund`, when Razorpay has sent it | +51,770 | −51,770 | | | |
| **Sum** | **0** | **0** | **0** | **0** | **0** |

Asha gets the booking fee back as well, and Kataar gives up both of its fees. Between the second and the third row the ledger says exactly what is true: we owe her ₹517.70. If Razorpay says no, the money stays there and is not forgotten.

A payment that came too late never was a sale. It gets one entry, `payment_to_refund`, and then the same `refund`.

### 8. Paying the organizer

Every morning at 10 (India), `PayoutsService` in `apps/api/src/modules/payouts/services/payouts.service.ts` looks at each organization:

1. **What do we owe for each event?** Add up `organizer_payable` over its sales and refunds, and take away what earlier payouts covered.
2. **Which events are due?** Those that ended at least 2 days ago. If the event was moved, the latest end that it ever had counts.
3. **One transfer for all of them,** if it is at least ₹100.

From `apps/api/src/modules/payouts/domain/payout-rules.ts`:

```ts
export const calculatePayout = (
  shares: EventShare[],
): { amountMinor: number; lines: EventShare[] } | null => {
  const lines = shares.filter(({ amountMinor }) => amountMinor !== 0);
  const amountMinor = sumBy(lines, (line) => line.amountMinor);
  return amountMinor < MIN_PAYOUT_MINOR ? null : { amountMinor, lines };
};
```

A share can be **below zero**. If Asha's order is given back after Rang Bhavan was paid for that event, we have paid ₹488.20 too much. That event then has −48,820 paise, and the next payout is smaller by that.

The payout, its lines for each event and its ledger entry (`organizer_payable` +48,820, `gateway_clearing` −48,820) are one transaction. Then a durable workflow named `payout:<id>` asks Razorpay for the transfer, in the same careful way as a
refund: first look for a transfer with our id in its notes, then ask with that id as the key against doubles.

After it, ₹29.50 of Asha's money are left at Razorpay: Kataar's ₹25.00 and the ₹4.50 of tax.

**Settlement** is the last step: the payment company sends what it holds to our bank, and keeps its own fee. **The ledger does not record that yet.** See the limits below.

## The data

| Table | Columns that matter | Why |
|---|---|---|
| `journal_entries` | `kind`, `reference_id`, `attempt`, `currency` | One movement. `reference_id` is the checkout, the refund or the payout. All together are unique with the organization, so nothing is booked twice |
| `ledger_lines` | `entry_id`, `account`, `amount_minor` | One side of a movement. Never 0 |
| `checkouts` | `amount_minor`, `fee_bps` | What was paid, and the fee rate of that day |
| `payout_accounts` | `provider_account_id`, `holder_name`, `account_last4`, `changed_at` | Where we pay to. The full account number and the tax number (PAN) are **not** here. They go to Razorpay and are never stored |
| `payouts`, `payout_lines` | `status`, `amount_minor`, `bank_reference`; `event_id`, `amount_minor` | One transfer, and how much of it is for which event |

`attempt` is part of the key, because the same refund can be paid, come back from the buyer's bank, and be paid again.

There are 7 accounts and 9 kinds of entries, all listed in `apps/api/src/common/constants/ledger.ts`. **No table holds a balance.** A balance is always the sum of the lines.

```mermaid
stateDiagram-v2
  [*] --> pending: written down, with its ledger entry
  pending --> sent: Razorpay has taken it
  pending --> failed: Razorpay said no, entry turned around
  sent --> paid: the bank's reference is there
  failed --> [*]: the next morning makes a new one
```

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| Our code writes an entry that does not add up | It is refused before any SQL, and by the database at the commit. The sale is undone with it | `assertBalanced` in `apps/api/src/modules/ledger/domain/postings.ts`, `apps/api/drizzle/0005_ledger.sql` |
| The same sale is booked twice | The unique key allows one entry of a kind for each checkout | `apps/api/src/modules/ledger/services/ledger.ts` |
| Somebody tries to change the past | The API's database role may not | `apps/api/drizzle/0005_ledger.sql` |
| The fee rate changes while people are paying | Each checkout keeps the rate it began with. The booking fee of a sale is what was paid over the price, not today's rate | `apps/api/src/modules/checkout/services/payment-events.service.ts` |
| An event falls through after its tickets were paid | Organizers are paid two days after the end, so the buyers' money is still here | `apps/api/src/modules/payouts/domain/payout-rules.ts` |
| A login is stolen and the bank account is changed | Only an owner may do that. All owners get a mail, and nothing is paid for 24 hours | `apps/api/src/modules/payouts/services/payout-accounts.service.ts` |
| Razorpay's answer to a transfer gets lost | It counts as "we do not know". We look for the transfer first, and then ask again under the same id | `apps/api/src/modules/payments/providers/razorpay-route.ts` |
| Razorpay refuses a payout | Its entry is turned around, and the money is due again the next morning | `returnPayout` in `apps/api/src/modules/payouts/services/payouts.service.ts` |
| Kataar has stopped an event because something looks wrong | Its money waits, also when the payout was written already | `transfer` in the same file |
| Two morning runs at once | The account's row is locked, so the second finds nothing left to pay | `createPayout` in the same file |

**The proof:** after 86,958 test checkouts on 17 and 18 December 2026, the lines of the whole ledger added up to 0, and `gateway_clearing` was exactly the money that was taken ([numbers](../../benchmarks/phase-2.md)).
Tests with random amounts check that fee, GST and share always make the whole (`apps/api/src/modules/ledger/domain/__test__/postings.spec.ts`).

## Why this way, and not the popular other way

Reasons for the ledger: `docs/decisions/phase-2.md`, D4 to D11. For payouts: `docs/decisions/phase-4.md`, D26 to D28. For the booking fee: `docs/decisions/phase-5.md`, D36.

| Other way | What is good about it | Why not here | When we would |
|---|---|---|---|
| **A balance column:** `organizer.balance += 488.20` | One number, quick to read | It says how much and never why. After a fault nobody can find out what is missing. And all sales of an organizer would queue for one row. (D4 rejects the close cousin, plain rows of payments, because they cannot show where money is owed. About a balance column itself we did not write down a reason) | As a copy for quick reading, next to the ledger, when adding up gets slow |
| **Numbers with a decimal point (floats)** | Easy to write | 0.1 cannot be stored exactly. Sums would be wrong by a paisa here and there | Never for money |
| **A library for decimals** | Exact and comfortable | One multiplication and one division do not need it | With many currencies and tax rules |
| **A database made for ledgers, such as TigerBeetle** | Built for exactly this, and very fast | A second store. The seat could be sold in one and the money be missing in the other, and it has to be run and watched | When writing the ledger becomes a real part of the load on Postgres |
| **Book it later,** from an event in a queue | The sale is a little faster | A crash in between leaves a sale without its money. Then somebody has to look for such sales | Never for the sale itself |
| **Pay organizers at once** | Organizers like it | If the event falls through, the money to give back is gone | Not planned |
| **Show the booking fee only at the end** | The first price looks lower | It is called drip pricing. India's rules on dark patterns (2023) forbid it, and it annoys people | Never |

**Why the organizer pays a fee and the buyer too.** At first only the organizer did (D3). On 25 December 2026 the owner added the booking fee. Its rate is in the code and not a setting, because the API and the pages must agree on it.

**Why only Razorpay pays organizers.** Stripe does not offer this for platforms in India. What was taken through Stripe is counted and shown apart, and is not paid out by itself.

## Limits today

- **Settlement is not recorded.** Razorpay and Stripe keep a fee of their own before they pay us. The ledger does not know that fee, nor our bank account. It will need new accounts.
- **Taxes for a marketplace are open.** India may ask Kataar to collect or keep back tax on organizers' sales (TCS and TDS), and to write GST invoices for its fees. A tax adviser has to say so first (step 11 of `docs/decisions/phase-8.md`).
- **What is owed is added up anew each time,** over every line of the organization. That is fine now. A comment in `apps/api/src/modules/payouts/repositories/organizer-shares.ts` says what comes later: a running balance for each event.
- **One fee rate for everybody.** An agreement with a single organizer would need an exception for them.
- **A transfer that Razorpay took and that never reaches the bank stays "sent".** We ask once a day, and nobody gets an alarm.
- **Who pays for a refund is not decided for good.** Today Kataar gives back its fees and bears what the payment company keeps (D36).
- **Payouts were tested against our fake Razorpay only.**

## Questions you may be asked

**1. Why do you store money as whole numbers?**
Because computers cannot store most decimal numbers exactly. With whole paise there is nothing to lose. The only places where a fraction can appear are the percentages, and there we decide how to round, once for each fee.

**2. What is double-entry bookkeeping, in one minute?**
Every movement has at least two sides, and they add up to zero. A buyer pays ₹500: the payment company holds 500 more, and we owe 500 more to others. If the sum of the whole book is not zero, something is wrong, and I can see it without knowing what.

**3. Asha pays ₹517.70 for a ticket of ₹500. Where does it go?**
₹488.20 to the theatre, ₹25.00 to Kataar and ₹4.50 to the tax office. The ₹25 are ₹10 from the theatre and ₹15 from Asha. In the ledger these are two entries, one for the sale and one for the booking fee.

**4. How do you round so that nothing gets lost?**
We round the fee and the tax, half up. The organizer's share is not rounded. It is what is left of the whole. So the parts always add up, for every amount. A test tries that with random amounts.

**5. How do you make sure that a sale and its money never come apart?**
They are written in one transaction in one database. The entry, the seat and the ticket are committed together. That is the main reason for keeping the ledger in Postgres and not in a database of its own.

**6. A developer makes a mistake and writes an unbalanced entry. What happens?**
The code checks it first. If somebody goes around that, a trigger in Postgres adds up the lines at the commit and refuses. And nobody can repair it in secret afterwards, because the API's role has no right to change or delete rows of the ledger.

**7. The theatre has been paid, and then a buyer gets a refund. Who pays?**
The buyer gets everything back. In the ledger the theatre's share for that event goes below zero, and the next payout is smaller by that. If there is never another event, that money is still owed to us, and the ledger says so.

**8. Your sum over all ledger lines gets slow one day. What do you do?**
Keep a running balance for each event, written in the same transaction as the lines. The lines stay the truth, and the balance is a copy that can be made again from them at any time. I would not throw the ledger away for speed.

## Read the code in this order

1. `packages/shared/src/helpers/booking-fee.ts`: what the buyer pays on top. Very short.
2. `apps/api/src/common/constants/ledger.ts`: the accounts and the kinds of entries, each with one sentence.
3. `apps/api/src/modules/ledger/domain/postings.ts`: all the arithmetic, as plain functions. The heart of this chapter.
4. `apps/api/src/modules/ledger/services/ledger.ts`: how one entry is written, once.
5. `apps/api/drizzle/0005_ledger.sql`: what the database itself refuses.
6. `apps/api/src/modules/checkout/services/refunds.service.ts`: the entries of a refund, one after the other.
7. `apps/api/src/modules/payouts/domain/payout-rules.ts`: when and how much an organizer is paid.
8. `apps/api/src/modules/payouts/services/payouts.service.ts`: the morning run.
9. `apps/api/test/ledger.test.ts`: attempts to break the book.
