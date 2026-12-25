import type { AwsClient } from 'aws4fetch';

export interface Connection {
  client: AwsClient;
  /** Private: what people sent, until it is checked. */
  uploads: string;
  /** What we drew from it, for everybody. */
  published: string;
  publicUrl: string;
}
