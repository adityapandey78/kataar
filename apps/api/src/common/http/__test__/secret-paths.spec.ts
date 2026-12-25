import { PATH_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { GREETING_LINKS, holdsSecret } from '@/common/http/secret-paths.js';
import { GreetingLinksController } from '@/modules/greetings/controllers/greetings.controller.js';

describe('paths that no trace may have', () => {
  it('are those with the token of a performer', () => {
    expect(
      [
        `${GREETING_LINKS}abc`,
        `${GREETING_LINKS}abc/videos`,
        `${GREETING_LINKS}abc/videos/1/sent?x=1`,
      ].map(holdsSecret),
    ).toEqual([true, true, true]);
    expect(['/v1/events/1/greetings', '/v1/greetings/1', undefined].map(holdsSecret)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('are the ones that the API really has', () => {
    expect(`/${String(Reflect.getMetadata(PATH_METADATA, GreetingLinksController))}`).toBe(
      `${GREETING_LINKS}:token`,
    );
  });
});
