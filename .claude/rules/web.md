---
paths:
  - "apps/web/**/*.{ts,tsx}"
---
# Storefront code

- `app/` holds routes only: read the address, fetch, render a module's page.
- In a module, `pages/` own data, session, timers and navigation; `components/` show what they are given, and only a panel that stands for itself loads what nobody else on the page shows; `helpers/` are plain functions; `services/` talk to the API; `constants/` hold the fixed words and `types/` the types.
- A page reads like a list of its parts. What it loads, remembers or waits for stands in a hook of its own (`hooks/`), named after what it does; a rule stands in `helpers/`, with a test.
- Addresses of pages come from `ROUTE` in `common/constants/routes.ts`.
- A page asks the API through `useApiQuery` or `useApiList` (`common/hooks`) with a question from a `services` file, where its key stands beside its request. A change goes through `useAction`. Only those hooks and `query-provider.tsx` import TanStack Query.
- A `services` file calls with `api.get`, `api.post` and so on (`common/services/api.ts`, axios). A failure of the API is written to the console there. Whoever catches any other failure and does not throw it again calls `logFailure`, except where nothing went wrong for anybody, such as storage that is switched off. Never log what was sent.
- Modules never import each other. What two of them need moves to `common`.
- Types of API answers come from `@kataar/shared` as `Json<T>`. Do not write one by hand.
- Reuse `apps/web/src/common/components` (Button, Notice, Poster, Ticket, Queue) and the colours and type in the global styles before adding anything.
- Clocks and countdowns use the server's `now`, not the phone's.
- Works with a keyboard and a screen reader, at 360 px wide, and with reduced motion. Animate `transform` and `opacity` only.
- The seat map stays at 60 frames per second with 50,000 seats: no React state per seat, no work per frame that grows with seats.
- `apps/web/demo`, `apps/web/e2e/venues.ts` and `apps/web/e2e/addresses.ts` also run in plain Node, so they use relative imports with `.ts`.
