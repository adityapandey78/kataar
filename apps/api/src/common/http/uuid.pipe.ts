import { type ArgumentMetadata, Injectable, ParseUUIDPipe } from '@nestjs/common';

/**
 * An id from an address, in the one spelling Postgres answers with. It takes capitals for the same id, but Valkey keys and signed
 * notes do not: a second spelling of an event would be a second, empty waiting room for it.
 */
@Injectable()
export class UuidPipe extends ParseUUIDPipe {
  override async transform(value: string, metadata: ArgumentMetadata): Promise<string> {
    return (await super.transform(value, metadata))!.toLowerCase(); // null only for a pipe made with `optional`
  }
}
