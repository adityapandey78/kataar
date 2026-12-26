# @kataar/sdk

Sell tickets with Kataar from your own software. Runs in Node 24 and other servers with `fetch` and Web Crypto; no dependencies.

```ts
import { Kataar, KataarError, pages, readWebhook } from '@kataar/sdk';

const kataar = new Kataar({ apiKey: process.env.KATAAR_API_KEY!, baseUrl: process.env.KATAAR_API_URL! });

const { shows } = await kataar.events.list({ when: 'upcoming' });
const hold = await kataar.holds.place(shows[0]!.id, { generalAdmission: [{ sectionId, quantity: 2 }] });
const booking = await kataar.holds.confirm(hold.id, undefined, { idempotencyKey: `till-7-sale-${saleNumber}` });

for await (const { orders } of pages((cursor) => kataar.orders.list({ cursor }))) save(orders);
```

- **Keep the key on a server.** Whoever has it can sell and refund for you.
- **Retries** are built in, and safe: every change carries an idempotency key. Give your own to be safe across restarts too.
- **A refusal** throws a `KataarError` with `status` and a stable `code`, such as `hold.sold_out`.
- **Money** is a whole number in the currency's smallest unit. **Times** are ISO 8601 strings.

A webhook, in any server that can give you the raw body:

```ts
const message = await readWebhook(process.env.KATAAR_WEBHOOK_SECRET!, request.headers, await request.text());
if (await isNew(message.id)) await handle(message);
```

`src/generated.ts` is made from `openapi.json`, which is made from the API itself. After changing the API, from the root:

```bash
pnpm --filter @kataar/api test:unit -u src/openapi
pnpm --filter @kataar/sdk generate
```
