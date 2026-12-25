import { Controller, Get, type LoggerService } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { DrizzleQueryError } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { describeError } from '@/common/errors/describe-error.js';
import { FailedQueryFilter } from '@/common/errors/failed-query.filter.js';

const SECRET = 'the-code-from-a-mail';
const failed = () =>
  new DrizzleQueryError(
    'delete from "ticket_waits" where "stop_code" = $1',
    [SECRET],
    new Error('the connection was lost'),
  );

@Controller()
class Fails {
  @Get()
  fail(): never {
    throw failed();
  }
}

it('is told by its cause: the values it was asked with may be secrets', () => {
  expect(describeError(failed())).toBe('the connection was lost');
  expect(describeError(new AggregateError([failed()], 'Twice'))).toBe(
    'Twice; the connection was lost',
  );
  expect(describeError(new DrizzleQueryError('select 1', [SECRET]))).toBe('A query failed');
});

it('that nobody caught is answered with 500, and the log has its cause and none of its values', async () => {
  const lines: unknown[][] = [];
  const note = (...words: unknown[]) => void lines.push(words);
  const logger: LoggerService = { log: note, warn: note, error: note };
  const module = await Test.createTestingModule({
    controllers: [Fails],
    providers: [{ provide: APP_FILTER, useClass: FailedQueryFilter }],
  })
    .setLogger(logger)
    .compile();
  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  const answer = await app.inject({ method: 'GET', url: '/' });
  await app.close();
  expect(answer.json()).toEqual({ statusCode: 500, message: 'Internal server error' });
  const written = lines
    .flat()
    .map((word) => (word instanceof Error ? `${word.stack} ${JSON.stringify(word)}` : String(word)))
    .join('\n');
  expect(written).toContain('the connection was lost');
  expect(written).not.toContain(SECRET);
  expect(written).not.toContain('stop_code');
});
