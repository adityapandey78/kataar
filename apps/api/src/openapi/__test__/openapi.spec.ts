import type { Route } from '@/openapi/types/openapi.js';
import 'reflect-metadata';
import { MODULE_METADATA, PARAMTYPES_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module.js';
import { addressOf, OPENAPI_DOCUMENT } from '@/openapi/document.js';
import { ROUTES } from '@/openapi/routes.js';

/** Not for API keys: people, buyers, payment providers and our own machinery use these. */
const PRIVATE = [
  '/healthz',
  '/readyz',
  '/v1/openapi.json',
  '/v1/me',
  '/v1/account',
  '/v1/team',
  '/v1/organizer-profile',
  '/v1/api-keys',
  '/v1/audit-events',
  '/v1/webhooks',
  '/v1/payout-account',
  '/v1/greeting-links',
  '/v1/store',
  '/v1/discover',
  '/v1/events/{id}/cancel',
  '/v1/events/{id}/date',
];

type Controller = Route['controller'];
const of = <T>(key: string, target: object): T[] =>
  (Reflect.getMetadata(key, target) as T[] | undefined) ?? [];
const controllersOf = (module: object, seen = new Set<object>()): Controller[] => {
  if (seen.has(module)) {
    return [];
  }
  seen.add(module);
  return [
    ...of<Controller>(MODULE_METADATA.CONTROLLERS, module),
    ...of<object>(MODULE_METADATA.IMPORTS, module).flatMap((imported) =>
      controllersOf(imported, seen),
    ),
  ];
};
const nameOf = (route: Route) => `${route.controller.name}.${route.handler}`;

describe('the description of the public API', () => {
  const served = controllersOf(AppModule).flatMap((controller) =>
    Object.getOwnPropertyNames(controller.prototype).flatMap((handler) => {
      const address = addressOf(controller, handler);
      return address ? [{ ...address, name: `${controller.name}.${handler}` }] : [];
    }),
  );

  it('has every route, except those that are private on purpose', () => {
    expect(served.length).toBeGreaterThan(50);
    const open = served.filter(
      ({ path }) => !PRIVATE.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)),
    );
    expect(ROUTES.map(nameOf).toSorted()).toEqual(open.map(({ name }) => name).toSorted());
  });

  it('describes the same request classes the routes check with', () => {
    for (const route of ROUTES) {
      const checked = (
        Reflect.getMetadata(
          PARAMTYPES_METADATA,
          route.controller.prototype as object,
          route.handler,
        ) as { name: string }[]
      ).filter(({ name }) => name.endsWith('Dto'));
      expect([nameOf(route), ...checked]).toEqual([
        nameOf(route),
        ...[route.query, route.body].flatMap((described) => (described ? [described.dto] : [])),
      ]);
    }
  });

  it('points only at what it holds, and names each operation once', () => {
    const json = JSON.stringify(OPENAPI_DOCUMENT);
    for (const [, group, name] of json.matchAll(/"#\/components\/(\w+)\/(\w+)"/g)) {
      expect(OPENAPI_DOCUMENT.components).toHaveProperty([group!, name!]);
    }
    expect(new Set(ROUTES.map(({ name }) => name)).size).toBe(ROUTES.length);
  });

  it('is what the SDK was made from', async () => {
    // Changed on purpose? Run this test with -u, then pnpm --filter @kataar/sdk generate
    await expect(`${JSON.stringify(OPENAPI_DOCUMENT, null, 2)}\n`).toMatchFileSnapshot(
      '../../../../../packages/sdk/openapi.json',
    );
  });
});
