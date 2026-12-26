# Servers

This chapter shows how Kataar gets from a laptop to servers: how it is packed, what it checks before it starts, how it stops, and how it stays up to date.
**Kataar is not in production.** The packing is built and tried in CI. Nobody has rented a server yet, and where it will run is a proposal. The list of what is missing before the first real sale is in this chapter too.

## What people see

Asha should never notice any of this. When we put a new version online while she pays, her payment goes on. When a server dies, another one answers.

Today a developer sees these commands:

| Command | What it does |
|---|---|
| `pnpm dev` | starts the databases in containers, brings the tables up to date, starts all programs on the laptop |
| `pnpm images:try` | builds what would go to a server, starts it as a server would, asks it questions, and stops it |
| `pnpm --filter @kataar/api db:migrate` | brings the database up to date |

## The idea in one picture

This is how it would stand on servers. The four boxes that we build are web, api, gate and worker.

```mermaid
flowchart LR
  V[Asha] --> LB[Load balancer]
  LB --> Web["web: pages"]
  LB --> Api["api: rules and money"]
  LB --> Gate["gate: waiting room"]
  Web -->|"asks for Asha, and says so"| Api
  Mig["api image, once before a deploy"] --> PG
  Api --> PG[(Postgres)]
  Api --> VK[(Valkey)]
  Gate --> VK
  Worker["worker: mails, webhooks, files"] --> PG
  Worker --> K[(Kafka)]
```

A **load balancer** is the one address that everybody calls. It spreads the requests over several copies of a program.

One idea carries the rest: **none of our four programs keeps anything**. What must last is in Postgres and in the picture storage. So a copy can be stopped, replaced or doubled at any time.

## How it works, step by step

### 1. On a laptop

`docker-compose.yml` starts what Kataar needs from others. Our own programs run outside of it, so that a change shows at once.

| Container | For what | Port on the laptop |
|---|---|---|
| Postgres 19 | all data | 5442 |
| Valkey 9.2 | counters, caches, the waiting room | 6400 |
| Kafka 4.0 | events for the worker | 9192 |
| Mailpit | catches every mail, so none leaves the laptop | 8030 to read them |
| SeaweedFS | stores pictures, speaks the language of S3 | 8343, only from this laptop |
| Grafana with its friends | shows traces | 3300 |

The first start also runs `infra/postgres/initdb/01-roles.sql`. It makes two database users: `kataar_owner`, who may change tables, and `kataar_app`, who may only read and write rows and can never pass the wall between organizers.

### 2. Four images from one file

An **image** is a packed program with everything it needs. A **container** is a running image. The `Dockerfile` in the root builds four:

| Image | What starts | Also inside |
|---|---|---|
| `api` | `dist/main.js`, port 4100 | the migrations, and the script that runs them |
| `worker` | `dist/worker.js`, no port | `ffmpeg`, for videos |
| `gate` | `src/main.ts` as it is, port 4200. Node 24 runs TypeScript without a build | |
| `web` | `next start`, port 3100 | the built pages |

The worker is the API's image with one more program:

```dockerfile
FROM api AS worker
USER root
RUN apt-get update && apt-get install --yes --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
USER node
CMD ["node", "--import", "./dist/instrumentation.js", "dist/worker.js"]
```

Four habits in this file are worth knowing:

- **The base is pinned by its digest**, a fingerprint of the exact content. The same name can point to something else tomorrow, a digest cannot.
- **No package may run its install script** (`--ignore-scripts`). Such a script is the usual way in when somebody takes over a package.
- **The programs run as the user `node`**, not as the administrator.
- **`.dockerignore` begins by leaving out everything**, then names the folders that go in. A new file with a key in it stays out without anybody thinking of it.

### 3. Trying the images

An image that builds may still not start. `scripts/try-images.ts` finds out, for every pull request:

1. Build all four, and start them with `infra/images/compose.yml`: a fresh Postgres and Valkey, then one run of the migrations, then our programs.
2. Wait until each says that it is ready, at most two minutes.
3. Ask questions from inside the worker: does the gate answer? Does Explore come with its styles and scripts? Can videos be made?
4. Start the website once without the address of the gate. It must refuse.
5. Stop everything, and look at how each program ended. One that had to be killed is a fault.

The keys for this run are made at random and thrown away.

### 4. Settings are checked at the start

A program that starts with a wrong setting fails later, in the middle of a sale. So `apps/api/src/config/env.ts` describes every setting with a **schema**, a description of what is allowed, and reads them all before anything else.
When something is wrong, the API does not start, and the error names all wrong settings at once.

Some services are optional, for example Stripe. There the rule is "all of its credentials, or none". Half a Stripe is a mistake and never a wish.

### 5. Keys that everybody can read

The repository is public, and `.env.example` holds keys that work, so that a new developer can start in a minute. The danger: somebody copies this file to a server. Then everybody on the internet knows the key that signs tickets. So production refuses them. From `apps/api/src/config/env.ts`:

```ts
    for (const name of OUR_KEYS) {
      if (env.NODE_ENV === ENVIRONMENT.PRODUCTION && KEY_THAT_EVERYBODY_KNOWS.test(env[name])) {
        context.addIssue({
          code: 'custom',
          message: 'production needs a key of its own, not the one of .env.example',
          path: [name],
        });
      }
    }
```

`NODE_ENV` is not in `.env.example`, on purpose. The image itself says "production". If the copied file said "development", it would switch the check off.

### 6. Who is asking?

The API lets one visitor make 1,200 requests a minute ([bots and limits](09-bots-and-limits.md)). It tells visitors apart by their internet address. Behind a load balancer that breaks: every request now comes from the load balancer. All buyers would share one limit, and a big sale would lock itself out.

Load balancers know this and add a header, `X-Forwarded-For`, with the address they were asked from. But anybody can send such a header. A robot could write a new address into each request and never reach a limit.

So the API is told which addresses are our own (`TRUSTED_PROXIES`), and reads the list **from the end**:

```
X-Forwarded-For: 198.51.100.1, 203.0.113.7, 10.0.0.2

10.0.0.2       ours, the server of the website: go on
203.0.113.7    not ours: this is the visitor. Stop here
198.51.100.1   written by the visitor. Never read
```

The website is a visitor of the API too: it asks while it draws a page for Asha. So it passes the list on. From `apps/web/src/common/services/visitor.ts`:

```ts
export const getForVisitor = async <Answer>(path: string): Promise<Answer> => {
  const visitor = (await headers()).get(FORWARDED_FOR);
  return api.get<Answer>(path, {
    headers: visitor ? { [FORWARDED_FOR]: visitor } : {},
    env: IS_DEMO ? { fetch: askDemo } : undefined,
  });
};
```

In production the API does not start without `TRUSTED_PROXIES`. A wrong guess would show only on the day of a big sale. Whoever has nothing in front writes `none`. The whole internet (`/0`) is refused.

### 7. Bringing the database up to date

A **migration** is a file that changes tables. There are 41 of them, in `apps/api/drizzle`. `apps/api/scripts/migrate.ts` runs the ones that are missing, before a deploy, as `kataar_owner`.

The danger is a queue. To add a column, Postgres needs the table for itself for a moment. If a long report is reading it, the migration waits. Everybody who comes after the migration waits behind it, buyers too. So the migration gives up quickly:

```ts
// A change to a table waits for whoever reads it, and everyone who comes after waits behind the change. It gives up instead,
// nothing is changed, and it can be run again: a deploy never holds up a sale.
const owner = new URL(DATABASE_OWNER_URL);
owner.searchParams.set('options', '-c lock_timeout=2s');
```

Our migrations run in one transaction, so all of them happen or none. The tables of the workflow engine follow, one transaction each.

Migrations are a step of their own and never part of starting the API. Ten copies that start at once would all try.

### 8. Two versions at the same time

During a deploy the old and the new version run side by side for a while, on the same tables. So a migration must not break the old version. An example is in `apps/api/src/common/db/schema/tickets.ts`: the new column `price_minor` may be empty for now, because the old version sells tickets and does not know it. A note says that it becomes required one release later.

### 9. How a program stops

A server asks a program to stop with a signal, `SIGTERM`, and kills it if it does not listen. Our programs finish what they are doing, close their connections and end.

This did not work at first. The framework closed everything and then sent the signal to itself again. In a container our program is process number 1, and Linux ignores a signal to number 1 that nobody handles. So it stood there until it was killed after ten seconds, at every deploy. The answer is one option, in `apps/api/src/main.ts`:

```ts
// In a container nobody else ends the process once everything is closed
app.enableShutdownHooks([], { useProcessExit: true });
```

In our trial each program gets 30 seconds, because a worker that waits for Kafka needed up to 9 (`docs/decisions/phase-8.md`). What happens to money when a program is killed all the same is what the chaos tests are for ([tests and quality](18-tests-and-quality.md)).

### 10. Is it alive? Is it ready?

These are two questions, with two addresses in the API and in the gate:

| Address | Question | What it checks | What a server does with "no" |
|---|---|---|---|
| `/healthz` | Is the program alive? | nothing but itself | starts it again |
| `/readyz` | Can it work now? | API: Postgres. It also tells whether Valkey answers. Gate: Valkey | sends no visitors for a while |

With one address for both, a short break of Postgres would restart every healthy copy of the API, and make a small problem big.

Why does a missing Valkey not count for the API? All copies miss it at the same moment. If each said "no", the load balancer would send nobody to any of them, although most of the API works without it. The gate can do nothing without Valkey, so there it counts.

### 11. Following one request

A **trace** shows where the time of one request went: 2 ms in this query, 5 ms in that call. **OpenTelemetry** is the common standard for it. `apps/api/src/instrumentation.ts` is loaded before everything else, and from then on every query and every call is written down without a word in our own code. On a laptop, Grafana shows the traces.

Addresses that are a secret themselves, such as the link that a performer gets for a greeting, are left out.

### 12. Scans

`.github/workflows/scan.yml` looks for two things in every pull request:

- **Packages with known faults** (`pnpm audit`). High and critical ones stop the pull request. It also runs every Monday, because faults are found in packages that nobody has touched.
- **Keys** (gitleaks), in every commit and not only in the newest one, because anybody can read them all.

## The data

What each program must be told. A missing required setting stops it at the start.

| Program | Needs |
|---|---|
| `api` | `DATABASE_URL`, `VALKEY_URL`, four signing keys, mail, its own and the website's address, `TRUSTED_PROXIES`, and the credentials of each service that is on |
| `worker` | the same as the API, and Kafka |
| migrations | `DATABASE_OWNER_URL`. No other program gets this one |
| `gate` | `GATE_SECRET`, the same as the API's, `VALKEY_URL`, `WEB_URL` |
| `web` | `API_URL`, `GATE_URL`, `WEB_URL`. No secret at all |

The website holds no key and no database address. Whoever breaks into it finds no key of ours there.

## What can go wrong, and what happens then

| Problem | What Kataar does | Where |
|---|---|---|
| A setting is missing or wrong | does not start, and names all of them | `apps/api/src/config/env.ts`, `apps/web/src/instrumentation.ts`, `apps/gate/src/config.ts` |
| Somebody copies `.env.example` to a server | the API and the worker refuse to start | `apps/api/src/config/env.ts` |
| A robot invents addresses | they are never read | `apps/api/src/app.setup.ts` |
| Valkey is down | the limits let everybody through, and whoever is signed in stays signed in. `/readyz` still says yes, and names what is missing | `apps/api/src/common/http/rate-limit.ts`, `apps/api/src/modules/health/controllers/health.controller.ts` |
| A table is busy during a migration | gives up after 2 seconds, nothing has changed, run it again | `apps/api/scripts/migrate.ts` |
| A program is killed in the middle of a refund | the next one with the same name goes on where it was | `apps/api/src/common/workflows/workflows.module.ts` |
| An image builds and does not start | CI fails | `scripts/try-images.ts` |
| Somebody pushes a key | Git refuses the commit where our hooks are installed. If not, CI finds it. The key must be changed all the same | `.githooks`, `.github/workflows/scan.yml` |

## Why this way, and not the popular other way

| Popular way | What is good about it | Why we did not take it | When we would |
|---|---|---|---|
| Believe `X-Forwarded-For` from anybody | one switch | a robot picks a new address for each request | not planned |
| Count the proxies ("the second from the end") | no list of addresses | Fastify 5 no longer trusts it, for the same reason | not planned |
| Four Dockerfiles | each is short | they repeat the first half of each other | not planned |
| Next's small `standalone` output | a smaller image | the browser tests use `next start`, so nothing would test what production runs | when `next start` can use it |
| Run migrations when the API starts | one step less | ten copies would all try | not planned |
| A small helper program (`tini`) that passes signals on | works for every language | the framework has an option for it | not planned |
| Fail on every known fault in a package | feels safe | there are four moderate ones today, in tools that no visitor reaches. Everybody would learn to look away | not planned |

### Where it could run: a proposal

The owner has not decided. `docs/decisions/phase-8.md` compares two companies. The amounts are rough estimates from 26 December 2026 and no quotes.

| | AWS in Mumbai | Hetzner in Singapore |
|---|---|---|
| Distance to Asha | in the country | Hetzner has no servers in India. These are the nearest |
| Postgres | somebody else keeps it alive, with a second copy that takes over | ours to run |
| Many machines for one day | yes | must be ordered in time |
| Cost a month | 700 to 1,000 US dollars, and 200 to 300 for a copy to practise on | 250 to 400 US dollars, plus our time |

The proposal is AWS, because the hour in which a database fails will be the hour of a sale. It has a price: Postgres 18 instead of 19, because 19 is there only as a preview. All our migrations have been tried on 18. And since everything is in containers and plain Postgres, moving away stays possible.

## Limits today

**What is left before the first real sale.** The numbers are the steps of `docs/decisions/phase-8.md`, where "must" is a proposal until the owner has agreed.

| Area | Missing | Step |
|---|---|---|
| Servers | an account, a budget, a domain, two sets of servers described as code, a store for keys, and the deploy itself. The images go nowhere yet | 17, 18 |
| Not losing data | backups, and bringing one back as an exercise, on a laptop and on the real servers | 6, 20 |
| Noticing trouble | goals for speed and failures, alarms, and a page for each alarm that says what to do | 7 |
| Valkey | a memory limit that refuses writes instead of throwing things away | 8 |
| Safety | only allowed scripts on the website, a security review of all code, videos in a worker without keys, payment messages only from the companies' own addresses | 5, 14, 24, 25 |
| The law | export and deletion of personal data (India's DPDP act), privacy notice and terms, GST invoices and taxes | 9, 10, 11 |
| Real partners | Razorpay, mail, picture storage and the check for robots with real accounts | 18 |
| Proof | a load test from 100,000 up to 15 million people | 21 |
| The door | a way to check a ticket, with a scanner or a published key | 26 |
| People | somebody who takes down a bad picture within hours | 27 |

**Smaller things to know:**

- Before a second copy of the API runs, each copy needs a name of its own (`DBOS__VMID`). Without it, the unfinished workflows of a copy that never comes back wait for nobody. The code says so (`apps/api/src/common/workflows/workflows.module.ts`).
- Whoever can send from inside a trusted network can claim any address. So the website must be reachable only through the load balancer. Step 17 has to close its port.
- The check for robots is simply off when its keys are missing, also in production. `.env.example` asks for them, and nothing enforces it.
- The gate does not check its own key. With another one than the API's nobody gets in, so a mistake shows at once.
- The worker has no health address. A server can only see whether its process runs.
- The images are not scanned for faults in Debian's packages. The API's image carries about 300 MB that nothing uses.

## Questions you may be asked

**1. Is this in production?**
No. The code is finished enough to run on servers, and CI packs and starts it for every change. There is no account, no domain and no buyer yet. I have a written list of what must happen before the first real sale, and backups and alarms are on it.

**2. What is in a container image, and why not copy the code to a server?**
The program, its packages and the exact version of Node. CI builds and starts it from the same file that would build it for a server, and it runs at any company. If I copy code, the server has its own versions of everything, and I find the difference during a sale.

**3. Why are there two health addresses?**
They answer different questions. "Alive" decides about a restart, "ready" decides about visitors. If the database is away for ten seconds, restarting the API does not help, so it should say "alive, but not ready".

**4. How does your rate limit work behind a load balancer?**
Every request comes from the load balancer, so I cannot use the address of the connection. The load balancer writes the real one into a header. I read that header from the end, skip the addresses that are mine, and take the first other one. What the visitor wrote stands before that and is never read.

**5. How do you change a table while people buy?**
With a short lock timeout and in two releases. The migration waits at most two seconds for the table, then gives up and leaves everything as it was, so buyers never queue behind it. And a new column starts as optional, because the old version is still selling for some minutes. The next release makes it required.

**6. What happens to a payment when you deploy?**
The old copy gets a signal, finishes its requests and ends. When the payment company tells us that Asha has paid, any copy can take the message, because everything about her order is in Postgres. A refund takes longer, so it is a workflow whose steps are stored, and the next copy goes on with it. We also test the hard version, by killing the process in the middle.

**7. Would you choose AWS or a cheaper company?**
For a ticket shop I would pay for the managed database. The cheaper servers save some hundred dollars a month, but then failover and backups are my job, and they fail when the load is highest, during a sale. The design does not depend on it: containers and plain Postgres run in both places.

**8. What would break first with ten copies of the API?**
Three known things. Each copy needs its own name for the workflow engine. Each opens a fixed number of connections to Postgres, so at some point a connection pooler has to stand in front. And a revoked API key keeps working for up to 10 seconds, because each copy remembers keys by itself. All three are written down in the code where they happen.

## Read the code in this order

1. `Dockerfile`: the four images, from top to bottom.
2. `infra/images/compose.yml`: which program needs what, in one page.
3. `scripts/try-images.ts`: how we know that they work together.
4. `apps/api/src/config/env.ts`: every setting, and what production refuses.
5. `apps/api/src/common/http/http-protections.ts`: where the visitor's address is counted.
6. `apps/web/src/common/services/visitor.ts`: how the website says for whom it asks.
7. `apps/api/scripts/migrate.ts`: a migration that never holds up a sale.
8. `apps/api/src/main.ts`: start and stop, in one screen.
9. `docs/decisions/phase-8.md`: every decision with its alternatives, and the whole list of steps.
