import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';

/** Postgres text cannot hold the NUL character, so anywhere it is sent it is a bad request and not a failure of ours. */
@Injectable()
export class RefuseNulPipe implements PipeTransform {
  transform(value: unknown): unknown {
    if (hasNul(value)) {
      throw new BadRequestException('Text must not contain the NUL character');
    }
    return value;
  }
}

const hasNul = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return value.includes('\0');
  }
  return typeof value === 'object' && value !== null && Object.values(value).some(hasNul);
};
