import type { INestApplicationContext } from '@nestjs/common';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ENV } from '@/config/env.js';
import { OperatorModule } from '@/operator/operator.module.js';
import { OperatorService } from '@/operator/services/operator.service.js';
import { testEnv } from '@test/support.js';

let app: INestApplicationContext;

beforeAll(async () => {
  app = await Test.createTestingModule({ imports: [OperatorModule] })
    .overrideProvider(ENV)
    .useValue(testEnv())
    .compile();
  await app.init();
});

afterAll(() => app?.close());

it('answers a command, and takes over no payment that an API left unfinished', async () => {
  expect(await app.get(OperatorService).run({ name: 'list' })).toMatch(/^Waiting for a check: \d+/);
  expect(await app.get(OperatorService).run({ name: 'numbers' })).toMatch(
    /^The last four weeks\nTickets got online: \d+/,
  );
  expect(DBOS.isInitialized()).toBe(false);
});

it('says so when there is no such store', async () => {
  await expect(
    app.get(OperatorService).run({ name: 'approve', store: 'nobody-here' }),
  ).rejects.toThrow('No store has the address');
});
