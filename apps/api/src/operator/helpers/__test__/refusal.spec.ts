import { NotFoundException } from '@nestjs/common';
import { expect, it } from 'vitest';
import { ConflictError } from '@/common/errors/domain-error.js';
import { refusalOf } from '@/operator/helpers/refusal.js';

it('says a refusal as one line that commands no terminal, and leaves a real fault to be thrown', () => {
  expect(
    refusalOf(
      new ConflictError('event.organizer_is_picked', 'Said\u001b[2K\nPicked. is there already'),
    ),
  ).toBe('Said [2K Picked. is there already');
  expect(refusalOf(new NotFoundException('No published event has this id'))).toBe(
    'No published event has this id',
  );
  expect(refusalOf(new TypeError('x is not a function'))).toBeNull();
});
