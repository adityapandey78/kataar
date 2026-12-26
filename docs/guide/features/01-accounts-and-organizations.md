# Accounts and organizations

This chapter is about two questions that every request has to answer: **who is asking**, and **whose data may they touch**.
Buyers need it to find their own tickets. Organizers need it so that their team, their sales and their buyers stay theirs. Every other feature of Kataar stands on it.

A few words first:

- **Organization:** one customer of Kataar, such as the theatre Rang Bhavan. In code its id is `orgId`.
- **Tenant:** the same thing seen from the database. Many organizations live in one database, and each is a tenant in it. That is what "multi-tenant" means.
- **Principal:** the caller of a request after we know who it is.
- **Row-level security (RLS):** a rule inside Postgres that decides, row by row, what a connection may see and write.

## What people see

**Asha buys tickets.**
1. She picks seat B12 for ₹500. Up to here she needs no account.
2. She presses "Hold tickets", types her email address and gets a code of 8 digits.
3. She types the code. If the address is new, this makes her account. There is no other sign-up form.
4. On her tickets page she is offered a **passkey**: next time her face, finger or screen lock is enough.

**Ravi opens the store of Rang Bhavan.**
1. At `/signup` he gives his name and address, and gets a code too.
2. He names his store and chooses its address, `/rang-bhavan`. He is now its owner.
3. He invites Meera as "finance". She gets a mail with a link, which works for 2 days and only for her address.
4. Under Settings he can add a password (12 characters or more), add passkeys, see his devices, and make an API key for the theatre's own software.
5. Under Settings, Activity he reads who did what.

## The idea in one picture

```mermaid
flowchart TD
  person["Ravi: session cookie"] --> PG["PrincipalGuard"]
  key["Till software: Bearer kt_..."] --> PG
  asha["Asha: session cookie, on /v1/store/rang-bhavan"] --> BG["BuyerGuard"]
  PG --> P["Principal: kind and orgId"]
  BG --> P
  P --> can["assertCan or buyerScope: may they do this?"]
  can --> T["TenantDb.withTenant(orgId, ...)"]
  T --> S["Postgres remembers app.org_id until the transaction ends"]
  S --> R["RLS policy: only rows with this org_id"]
```

There are two separate walls. `assertCan` asks about the **action** ("may Meera refund?"). RLS asks about the **row** ("does this order belong to Rang Bhavan?"). If somebody forgets one of them, the other still stands.

## How it works, step by step

### 1. Signing in

We did not write the sign-in ourselves. **Better Auth** is a library that does it, and it is set up in `apps/api/src/modules/auth/services/auth.ts`. There are three ways in:

| Way | How it is made safe |
|---|---|
| **Code by email** | 8 digits, good for 10 minutes and for one use, 3 guesses, stored as a hash. At most 5 codes to one address in 10 minutes. That leaves 1 chance in 46,000 for a whole day of guessing at one mailbox (`docs/decisions/phase-3.md`, D2) |
| **Password** | At least 12 characters. It can only be added after the address is proven, through a mailed link. A reset ends all sessions of that person |
| **Passkey** | A key pair on the person's device. It works only on our own website, so a fake page cannot steal it |

**How it started.** The first version had a normal sign-up with a password. Our security review broke it. An attacker signs up with the address of somebody who was just invited, and chooses a password. The real person confirms the mail, and has now switched on the attacker's password. So today every account begins with a code, and `disableSignUp: true` closes the old way (`docs/decisions/phase-4.md`, D6).

After sign-in the browser holds a cookie with a random token. The session behind it is in Postgres, with a copy in Valkey (a fast store in memory, like Redis). The session also names the organization that the person acts for right now, `activeOrganizationId`.

### 2. The bridge to the library

Better Auth speaks the web standard: a `Request` comes in, a `Response` goes out. Our server is Fastify, which has its own objects. `apps/api/src/modules/auth/helpers/fastify-bridge.ts` translates:

```ts
export const toWebRequest = (req: FastifyRequest, baseUrl: string): Request => {
  const hasBody = !BODILESS_METHODS.has(req.method) && req.body !== undefined && req.body !== null;
  const headers = fromNodeHeaders(req.headers);
  headers.set(CLIENT_IP_HEADER, req.ip);
  return new Request(new URL(req.url, baseUrl), {
    method: req.method,
    headers,
    body: hasBody ? JSON.stringify(req.body) : undefined,
  });
};
```

The row with `CLIENT_IP_HEADER` matters. The library counts sign-in attempts for each client address. If it read the usual header `X-Forwarded-For`, an attacker could send a new made-up address with every guess and never be stopped. We always overwrite our own header with the address that Fastify saw (`docs/decisions/phase-1.md`, D16).

`apps/api/src/modules/auth/auth.module.ts` puts the bridge at `/v1/auth/*`. The library offers many more routes than we want, so `apps/api/src/modules/auth/helpers/open-routes.ts` holds a list of those that are open. Everything else answers 404, also what a later version of the library may add. A hook in `apps/api/src/modules/auth/services/auth-hooks.ts` checks the list before every request.

### 3. Three kinds of caller

After the guard, no other code asks "was this a cookie or a key?". It gets a `Principal`, from `apps/api/src/common/types/principal.ts`:

```ts
export type Principal =
  | { kind: typeof PRINCIPAL_KIND.USER; userId: string; orgId: string; role: OrgRole }
  | { kind: typeof PRINCIPAL_KIND.API_KEY; keyId: string; orgId: string }
  /** Someone buying from this organization's store. Not a member of it: sees and changes only their own purchases. */
  | { kind: typeof PRINCIPAL_KIND.BUYER; userId: string; orgId: string };
```

| Kind | Who | Where the organization comes from | Made by |
|---|---|---|---|
| `user` | Ravi or Meera in the dashboard | The active organization of the session | `apps/api/src/modules/auth/guards/principal.guard.ts` |
| `api_key` | The theatre's own software | The key belongs to one organization | The same guard |
| `buyer` | Asha | The store in the address, `/v1/store/rang-bhavan/...` | `apps/api/src/modules/store/guards/buyer.guard.ts` |

- For a `user`, the guard reads the role from the table `member` **on every request**. So when Ravi removes Meera, her next request is refused, although her cookie is still good.
- If Ravi himself buys a ticket in his own store, he is a `buyer` there. His role gives him nothing on that page.
- Some routes need a person and no organization, such as "my tickets in all stores". They use the smaller `SessionGuard`.

### 4. Roles and permissions

Code never asks "is this an admin?". It asks "may this caller do this?". The table is in `packages/shared/src/constants/access.ts`, so the API and the screens read the same one:

```ts
export const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly Permission[]>> = {
  [ORG_ROLE.OWNER]: PERMISSIONS,
  // The same, except that only an owner makes or removes owners, and says where the money goes.
  [ORG_ROLE.ADMIN]: PERMISSIONS.filter(
    (permission) => permission !== PERMISSION.PAYOUT_ACCOUNT_MANAGE,
  ),
  // ...
  [ORG_ROLE.FINANCE]: [PERMISSION.ORDER_READ, PERMISSION.ORDER_REFUND, PERMISSION.PAYOUT_READ],
  [ORG_ROLE.SUPPORT]: [PERMISSION.ORDER_READ, PERMISSION.ORDER_REFUND],
  [ORG_ROLE.GATE_STAFF]: [],
};
```

The check is one call at the top of a service: `assertCan(principal, PERMISSION.ORDER_REFUND)`, from `apps/api/src/modules/auth/helpers/permissions.ts`.

- A person has exactly **one** of six roles in an organization: owner, admin, event manager, finance, support, gate staff.
- An **API key** may run the business (events, sales, orders, refunds), but not decide who has access. It cannot make keys, change the team, change webhooks, read the activity, rename the organization or change the bank account.
- A **buyer** has no permission at all. Where both staff and buyers may come, `buyerScope` answers "only their own" for a buyer and "every one" for staff.
- Screens hide what a role cannot do. That is politeness. The protection is in the API.

### 5. Invitations

Better Auth stores and mails the invitation. We added a rule in `apps/api/src/modules/auth/services/organization-plugin.ts`: when Meera accepts, we look at whoever invited her **again**. That person must still be on the team, still be allowed to invite, and be an owner if the role is owner. Without this, somebody who is about to be removed could invite a second mailbox of their own and walk back in (`docs/decisions/phase-4.md`, D13).

### 6. API keys, and the 10 seconds

A key looks like `kt_...`. The full key is shown once. The database holds only its hash (a fingerprint that cannot be turned back).

**How it started.** The library writes `last_request` to the row of the key each time the key is checked. In our first load test all requests of one organizer waited for the lock on that one row. So `apps/api/src/modules/auth/services/api-key-verifier.ts` checks keys itself and remembers the answer:

```ts
async verify(rawKey: string): Promise<VerifiedKey | null> {
  const hash = await defaultKeyHasher(rawKey);
  const now = this.clock.now();
  const cached = this.cache.get(hash);
  if (cached && cached.trustedUntil > now.getTime()) {
    return cached.lookup;
  }
  // ...
  const lookup = this.lookUp(hash, now);
  this.cache.set(hash, { lookup, trustedUntil: now.getTime() + CACHE_TTL_MS });
  try {
    const key = await lookup;
    // Never remember a miss: a key created a moment later must work at once.
    if (!key) {
      this.cache.delete(hash);
    }
    return key;
  }
  // ... an error is not remembered either
}
```

Two details are worth a look. The cache holds the **promise** and not the answer, so 500 requests in the same moment make one database read. And `last_request` is written only when the database is read, so at most about once in 10 seconds for each API process.

### 7. The wall in the database

This is the most important part of the chapter. Every table of an organization has a column `org_id` and this policy, from `apps/api/src/common/db/schema/rls.ts`:

```ts
export const tenantIsolation = (orgId: AnyPgColumn) =>
  pgPolicy('tenant_isolation', {
    for: 'all',
    to: appRole,
    using: sql`${orgId} = nullif(current_setting('app.org_id', true), '')::uuid`,
    withCheck: sql`${orgId} = nullif(current_setting('app.org_id', true), '')::uuid`,
  });
```

- `using` decides which rows can be read, changed or deleted.
- `withCheck` decides which rows can be written. Rang Bhavan cannot write a row with the `org_id` of somebody else.
- `current_setting('app.org_id', true)` reads a small note that we leave on the transaction. When there is no note, the value is null. Nothing is equal to null, so **no note means no rows**. This is called "fail closed": a mistake shows an empty page, and never the data of a stranger.

The note is written in one place, `apps/api/src/common/db/tenant-db.service.ts`:

```ts
const inTenant = <T>(
  db: Db,
  orgId: string,
  fn: (tx: Tx) => Promise<T>,
  config?: PgTransactionConfig,
): Promise<T> =>
  db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
    return fn(tx);
  }, config);
```

`withTenant(orgId, fn)` calls this, and turns a lost race in Postgres (a deadlock, for example) into the answer `409 busy.retry`. The last `true` means "only for this transaction". Connections are shared: the same one serves Rang Bhavan now and another theatre a moment later. Postgres forgets the note at the end of the transaction, so it cannot leak to the next one.

A service that uses it looks like this (pseudocode):

```
refund(principal, orderId):
  assertCan(principal, 'order.refund')          // may they do this?
  withTenant(principal.orgId, tx =>             // whose rows?
    order = tx: select ... where id = orderId   // no org_id needed: RLS adds it
    if none: 404                                // also when it belongs to somebody else
    change it, and write the audit row with the same tx)
```

### 8. The other doors

Some questions cross organizations. Each has its own small door in `TenantDb`, with its own policy on the few tables that need it. Nobody switches RLS off.

| Door | Who uses it | What it sees |
|---|---|---|
| `withTenant` | Nearly everything | One organization, read and write |
| `forReport` | Sales reports and downloads | The same, read only, over 4 connections of its own |
| `asBuyer` | "My tickets" and saved events | A person's own holds in every store, read only, and what they saved, which they can change |
| `asPublic` | Explore | Published events of all stores with venues, prices and batches, and which organizers Kataar has approved. Read only, over 4 connections of its own |
| `asKataar` | The worker, "Tell me if tickets come back" | Who waits for tickets, plus one organization when it is named |
| `asOperator` | `pnpm operator`, Kataar's own commands | Reports about events and organizers that wait for a check, read only |

"My tickets" shows how they work together. `asBuyer` finds the stores where Asha has holds. Then each store is read with `withTenant`, one after the other (`apps/api/src/modules/account/services/my-tickets.service.ts`).

### 9. Two database roles

Postgres does not apply RLS to the owner of a table. So the API must not be the owner. `infra/postgres/initdb/01-roles.sql` makes two roles:

- `kataar_owner` owns the tables and runs the migrations (changes to the tables).
- `kataar_app` (`NOBYPASSRLS`) is what the API and the worker connect as. It can read and write rows, and it cannot change tables or switch RLS off.

### 10. Idempotency keys

"Idempotent" means: doing it twice has the same result as doing it once. The theatre's software sends `POST .../holds`, and the network breaks before the answer comes. Did it work? It sends the same request again with the same `Idempotency-Key` header, and gets the first answer back.

`apps/api/src/common/idempotency/idempotency.interceptor.ts` stands in front of every route that changes something, when the header is sent (pseudocode):

```
claim(orgId, key, hash of method + address + body):
  key is new                      -> run the request, then store status and body
  key is known, other hash        -> 422, this key was used for something else
  key is known, finished          -> send the stored answer, with "Idempotent-Replayed: true"
  key is known, still running     -> 409 idempotency.in_progress
  still "running" after 60 s      -> its process died: take it over and run
```

- Keys are kept for 24 hours and belong to one organization. A buyer's key also carries their user id. Otherwise two buyers who send the same key and body would share one answer (`docs/decisions/phase-3.md`, D4).
- An answer with a secret in it is never stored. Such routes carry `@IdempotencyExempt()`, for example the one that makes an API key.

### 11. The audit log

`AuditService.record(tx, orgId, event)` in `apps/api/src/common/audit/audit.service.ts` takes the transaction of the change itself. So the change and its record are saved together, or neither is. The API's role may only add and read these rows: a migration took away its right to change or delete them (`apps/api/drizzle/0006_integrity_fixes.sql`).

What the auth library changes (a new member, a changed role) is saved by the library in its own way. For those, hooks call `recordForOrg` afterwards, in a second transaction.

## The data

| Table | What matters in it | Why |
|---|---|---|
| `user` | `email` (unique), `name` | One person, whether they buy or sell |
| `session` | `token`, `active_organization_id`, `expires_at` | Who is signed in, and for whom they act |
| `account` | `password` | The hash of a password, for those who added one |
| `passkey` | `public_key`, `user_id` | Only the public half. The private half never leaves the device |
| `organization` | `name`, `slug` (unique) | The slug is the store's address. It never changes, because buyers have links to it |
| `member` | `organization_id`, `user_id`, `role` | Who is on which team |
| `invitation` | `email`, `role`, `inviter_id`, `expires_at` | Who invited, because their right is checked again |
| `apikey` | `key` (a hash), `start`, `reference_id` | `reference_id` is the organization. `start` shows the first characters in the list |
| `idempotency_keys` | (`org_id`, `key`) as primary key, `request_hash`, `state`, `response_body` | The primary key makes sure that only one of two equal requests runs |
| `audit_events` | `actor_type`, `actor_id`, `action`, `target_id`, `metadata` | Who, what, on what |

- **The first eight have no RLS.** The library has to find a person by email before any organization is known. Our own code that reads them must name the organization itself, as `apps/api/src/modules/account/services/team.service.ts` does.
- **Six tables have an `org_id` and no RLS,** on purpose: the queues for mails, pictures, videos and webhooks, the outbox, and `payment_routes`. The worker or a payment message has to find the organization first. They hold ids and bookkeeping, and no names or addresses. A test lists all six, so a seventh would fail it (`apps/api/test/rls.test.ts`).
- **Foreign keys carry `org_id` too.** Postgres does not use RLS when it checks a foreign key. So an event points to its venue with (`org_id`, `venue_id`) together, and can never point at the venue of another theatre (`docs/decisions/phase-1.md`, D2).
- **In Valkey only:** codes, password links and the counters for limits. Losing them means asking for a new code.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| A developer forgets `withTenant` | A read finds no rows, and a write is refused | `apps/api/src/common/db/schema/rls.ts` |
| A developer forgets `where org_id = ...` | Nothing. RLS adds it | The same |
| Ravi asks for an order of another theatre | 404 "not found", and not "forbidden", so he does not learn that it exists | `apps/api/src/common/db/first-or-not-found.ts` |
| Meera was removed, but her cookie is still good | Her next request gets 403 | `apps/api/src/modules/auth/guards/principal.guard.ts` |
| An API key leaks | Revoke it: this process forgets it at once, others after 10 seconds at most. It could never make keys, change the team or the bank account | `apps/api/src/modules/auth/services/api-key-verifier.ts` |
| A program guesses codes or passwords | Limits for each client address and for each mailbox | `apps/api/src/modules/auth/services/auth-hooks.ts` |
| Somebody asks for a new password for a strange address | The same answer, and as fast, whether or not there is an account. The mail goes out after the answer | `apps/api/src/modules/auth/services/auth.ts` |
| The same request comes twice at the same moment | One runs, the other gets 409 and can ask again | `apps/api/src/common/idempotency/idempotency.service.ts` |
| Two people change the same thing, and Postgres stops one | 409 `busy.retry`: nothing was changed, try again | `apps/api/src/common/db/tenant-db.service.ts` |
| Explore is crowded | Its 4 connections are full, and it answers 503. The 20 for selling stay free | `apps/api/src/common/db/db.module.ts` |
| Valkey is down | Our limits let everybody through, and API keys go on working. Sessions are read from Postgres, so whoever is signed in stays signed in. Signing in and out, and every change of an account, answers 503 "try again" | `createValkeyStorage` in `apps/api/src/modules/auth/services/auth.ts`, `apps/api/src/modules/auth/auth.module.ts` |

## Why this way, and not the popular other way

### Keeping tenants apart

| Way | What is good about it | Why we did not take it | When we would |
|---|---|---|---|
| **A database for each tenant** | The strongest wall. One customer can be restored or moved alone | Cost, and the number of connections | One very large organizer who needs their own |
| **A schema for each tenant** | One database, names kept apart | With 10,000 organizers, every change to a table runs 10,000 times | We wrote down no such case |
| **`where org_id = ...` by hand** | Simple, and works with every database | One forgotten filter shows a stranger's data, and nobody notices | Never alone. For the auth tables we have to |
| **RLS (ours)** | The database checks every query, also the one somebody writes at 3 am | Its price: each piece of work needs a transaction and one more small statement | |

Reasons: `docs/decisions/phase-0.md`, D7 and D8.

### Signing in

| Way | What is good about it | Why we did not take it |
|---|---|---|
| **Write it ourselves** | Full control, no library to follow | Weeks of work where each mistake is a security hole |
| **Auth0 or Clerk** | Ready screens, and somebody else is on call | Our users' data would lie with another company, the price grows with active users, and it makes India's privacy law (the DPDP Act) harder to follow |
| **Auth.js** | Well known with Next.js | Weaker for organizations and API keys |
| **Keycloak** | Complete and free | One more service to run |
| **Better Auth (ours)** | A library inside our process, with tables in our Postgres | Its price: its tables have no RLS, and we have to close routes that we do not want |

Reasons: `docs/decisions/phase-0.md`, D9. We would look again if the library blocks something we need.

### Sessions, and not JWT

A **JWT** is a signed note that says who somebody is. The server can check it without a database, which is fast and good between many services. The problem is taking it back: until it runs out, a removed person still holds a valid note. The usual repair is a list of bad notes, and then there is a lookup again.

We use sessions: a random token, looked up on each request. We did not write down a decision about JWT. What the code gains is that a removal, a new role or "sign out my other devices" counts from the next request. A signed note is a good fit where nobody has to take it back. The waiting room uses small signed notes of our own for that (`packages/shared/src/helpers/signed-token.ts`).

### NestJS, and not Express or Fastify alone

Express or plain Fastify is less to learn. Our own waiting room is plain Fastify, because it is small. The API has more than 20 modules that share a transaction, guards and a clock. **NestJS** gives them one structure: modules, and dependency injection (a class says what it needs, and gets it), which also lets a test put in its own clock. Fastify still does the HTTP work underneath, because it is faster than Express and has better hooks (`docs/decisions/phase-0.md`, D1).

### Drizzle, and not Prisma or TypeORM

An **ORM** lets you write queries in TypeScript. Prisma has a friendly language for the tables and good tools. But the heart of Kataar is SQL that must be said exactly: `FOR UPDATE SKIP LOCKED`, partial indexes, check constraints, RLS policies. Prisma hides the locks and is weaker with RLS. Drizzle stays close to SQL, is typed, and can hold the policy beside its table. Its price is that it builds the SQL text on each call, which costs processor time (`docs/decisions/phase-0.md`, D6). We did not write down a reason about TypeORM.

## Limits today

- **A revoked key can live 10 seconds more** on the other API processes, because each has its own cache. Planned: tell the others through Valkey when more than one process runs. Marked `ponytail:` in the code, our word for a deliberate shortcut.
- **All API keys can do the same.** A key that may only read, or only for one event, does not exist yet.
- **Nobody can sign in or out while Valkey is down.** Codes and limits are only there. And a session that ends in Postgres alone would work again once Valkey is back with its old copy, so we say "try again" and not "you are signed out" (`docs/decisions/phase-8.md`, D8).
- **Two transactions for idempotency.** The change is saved first and its answer after it. If the process dies between the two, a repeat after 60 seconds runs the work again. Where that would hurt, the tables stop it: one hold can only become one booking.
- **Refusals by a business rule are not stored.** "Seat B12 is taken" (409) frees the key, so a repeat asks again. Nothing was changed by the first try, so nothing happens twice.
- **Old idempotency keys** are deleted only when the same key comes back.
- **What the library changes is recorded a moment later,** in a second transaction. After a crash between the two, the change is there and its record is not.
- **A new session starts in the organization joined first,** and not in the one used last.
- **Not built:** changing an email address, deleting an organization, codes from an authenticator app, roles that an organizer defines (`docs/decisions/phase-4.md`, section 1).

## Questions you may be asked

**1. What does multi-tenant mean, and who is a tenant here?**
Many customers share one application and one database, and each sees only their own data. In Kataar the tenant is the organization, such as a theatre. Every table that belongs to a theatre has a column `org_id`.

**2. What is the difference between authentication and authorization in your code?**
Authentication is who you are: the guard reads a cookie or an API key and makes a `Principal`. Authorization is what you may do: `assertCan` compares the role with one table of permissions. After that, row-level security checks each row in the database. So there are three checks, and each one is small.

**3. How do you make sure that one organizer never sees the data of another?**
Postgres does it. Each transaction carries the id of the organization, and a policy on each table compares it with `org_id`. When the id is missing, the policy finds nothing, so a bug shows an empty page. The API connects as a role that cannot switch this off, and tests run as that same role.

**4. You use a connection pool. Can the tenant of one request leak into the next?**
No, because the setting is local to the transaction. We use `set_config` with `true` as the last value, and Postgres drops it at commit and at rollback. The test runs everything over one single connection to prove it. A setting for the whole connection would be a real leak.

**5. Why two database roles?**
Row-level security does not apply to the owner of a table. If the API connected as the owner, all policies would be there and do nothing. So the owner runs migrations only, and the API connects as `kataar_app`, which may read and write rows but cannot change tables.

**6. An API key is checked on every request. How do you keep that fast, and what is the price?**
We look the key up by its hash and trust the answer for 10 seconds in the memory of the process. We also keep the promise in the cache, so many requests at once share one read. The price is that a revoked key can live up to 10 seconds on another process. Before that, every request wrote to the row of the key, and all traffic of one customer waited for one lock.

**7. How does an idempotency key work, and why is it in Postgres and not in Valkey?**
The first request inserts the key, and the primary key makes sure that only one insert wins. The others get the stored answer, or 409 while the first still runs. A hash of the request finds a client that uses one key for two different things. Valkey would be faster, but if it lost its memory, a repeat would run again, and this protects sales.

**8. RLS cannot help when a buyer wants their tickets from all stores. What do you do?**
We add one narrow policy: a transaction that names a person sees that person's holds, read only, in one table. From those we learn the stores, and then read each store in the normal way. We could have switched RLS off for this query, but then one forgotten filter would show the tickets of everybody. With the policy it shows nothing.

## Read the code in this order

1. `apps/api/src/common/types/principal.ts`: the three callers. Everything else uses this type.
2. `apps/api/src/modules/auth/guards/principal.guard.ts`: from a cookie or a key to a principal.
3. `packages/shared/src/constants/access.ts`: who may do what, on one page.
4. `apps/api/src/modules/auth/helpers/permissions.ts`: the check, and what a key may never do.
5. `apps/api/src/common/db/schema/rls.ts`: all policies, with the reason for each.
6. `apps/api/src/common/db/tenant-db.service.ts`: the doors into the database.
7. `apps/api/test/rls.test.ts`: what we promise about them, as tests.
8. `apps/api/src/modules/auth/services/auth.ts`: how the library is set up. Then `apps/api/src/modules/auth/services/auth-hooks.ts` for our rules around it.
9. `apps/api/src/modules/auth/services/api-key-verifier.ts`: a small cache done with care.
10. `apps/api/src/common/idempotency/idempotency.service.ts`: how one of two equal requests wins.

Every file of these folders is listed in [the map of the API's platform](../files/api-platform.md).
