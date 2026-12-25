import type { LookupAddress } from 'node:dns';
import { Resolver } from 'node:dns/promises';
import { Agent, type AgentOptions, request } from 'node:https';
import type { LookupFunction } from 'node:net';
import { Injectable } from '@nestjs/common';
import { addressProblem, isPublicAddress } from '@/common/webhooks/public-address.js';
import { WEBHOOK_USER_AGENT } from '@/common/webhooks/user-agent.js';

const TIMEOUT_MS = 10_000;
/** Only the status is of use. A longer answer ends the connection, so nobody can keep us reading. */
const MAX_ANSWER_BYTES = 64 * 1024;

/** Not `dns.lookup`: that has two threads for the whole process, and names that never answer would block everyone's. */
const resolver = new Resolver({ timeout: 2_000, tries: 1 });

const addressesOf = async (name: string): Promise<LookupAddress[]> => {
  const [v4, v6] = await Promise.all([
    resolver.resolve4(name).catch(() => []),
    resolver.resolve6(name).catch(() => []),
  ]);
  return [
    ...v4.map((address) => ({ address, family: 4 })),
    ...v6.map((address) => ({ address, family: 6 })),
  ];
};

/** Refuses a name that leads into a private network, at the connection itself, so a name that changes in between cannot get past. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  void addressesOf(hostname).then((addresses) => {
    const [first] = addresses;
    if (!first) {
      return callback(new Error(`${hostname} has no address`), '');
    }
    if (!addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new Error(`${hostname} is not on the internet`), '');
    }
    return options.all ? callback(null, addresses) : callback(null, first.address, first.family);
  });
};

/** Posts to addresses that strangers chose: https only, never into our own network, no redirects, ten seconds at most. */
@Injectable()
export class WebhookTransport {
  private readonly agent = new Agent({ keepAlive: true, lookup: publicLookup } as AgentOptions);

  /** The status of the answer, or null when there was none. */
  post(url: string, headers: Record<string, string>, body: string): Promise<number | null> {
    if (addressProblem(url)) {
      return Promise.resolve(null);
    }
    return new Promise((settle) => {
      const outgoing = request(url, {
        method: 'POST',
        agent: this.agent,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          ...headers,
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
          'user-agent': WEBHOOK_USER_AGENT,
        },
      });
      outgoing.on('error', () => settle(null));
      // An answer that wants to switch protocols ends in neither an error nor a response
      outgoing.on('close', () => settle(null));
      outgoing.on('response', (answer) => {
        settle(answer.statusCode ?? null);
        let bytes = 0;
        answer.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > MAX_ANSWER_BYTES) {
            answer.destroy();
          }
        });
        answer.on('error', () => undefined);
      });
      outgoing.end(body);
    });
  }
}
