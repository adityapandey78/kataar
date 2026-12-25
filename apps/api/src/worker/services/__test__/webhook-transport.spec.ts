import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPublicAddress } from '@/common/webhooks/public-address.js';
import { WebhookTransport } from '@/worker/services/webhook-transport.js';

const dns = vi.hoisted(() => ({ answers: ['127.0.0.1'] }));
vi.mock('node:dns/promises', () => ({
  Resolver: class {
    resolve4 = () => Promise.resolve(dns.answers);
    resolve6 = () => Promise.reject(new Error('ENODATA'));
  },
}));
vi.mock('@/common/webhooks/public-address.js', { spy: true });

describe('sending to an address a stranger gave us', () => {
  const files = mkdtempSync(join(tmpdir(), 'kataar-tls-'));
  const [key, cert] = [join(files, 'key.pem'), join(files, 'cert.pem')];
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      key,
      '-out',
      cert,
      '-days',
      '1',
      '-subj',
      '/CN=hooks.example.com',
    ],
    { stdio: 'ignore' },
  );
  let connections = 0;
  let endlessClosed = false;
  const got: { path?: string; id?: unknown; body: string }[] = [];
  const server = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        got.push({ path: request.url, id: request.headers['webhook-id'], body });
        switch (request.url) {
          case '/moved':
            return response.writeHead(302, { location: '/ok' }).end();
          case '/switch':
            return void response.socket!.end(
              'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n',
            );
          case '/silent':
            return;
          case '/endless': {
            const more = setInterval(() => response.write('x'.repeat(32 * 1024)), 1);
            response.on('close', () => {
              clearInterval(more);
              endlessClosed = true;
            });
            return;
          }
          default:
            return response.writeHead(204).end();
        }
      });
    },
  );
  server.on('connection', () => connections++);
  let port: number;
  const post = (path: string, host = 'hooks.example.com') =>
    new WebhookTransport().post(
      `https://${host}:${port}${path}`,
      { 'webhook-id': 'm1' },
      '{"é":1}',
    );

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });
  beforeEach(() => {
    connections = 0;
    got.length = 0;
    server.closeAllConnections();
    vi.mocked(isPublicAddress).mockReset();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    // A public name that leads to this machine
    dns.answers = ['127.0.0.1'];
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
    rmSync(files, { recursive: true });
  });

  it('never connects to a private address, whether written out or behind a public name', async () => {
    for (const host of ['hooks.example.com', '127.0.0.1', 'localhost']) {
      expect(await post('/ok', host)).toBeNull();
    }
    expect(connections).toBe(0);
  });

  it('refuses a name that leads to a private address besides a public one', async () => {
    for (const answers of [
      ['8.8.8.8', '127.0.0.1'],
      ['127.0.0.1', '8.8.8.8'],
    ]) {
      dns.answers = answers;
      expect(await post('/ok')).toBeNull();
    }
    expect(connections).toBe(0);
  });

  it('takes a switch of protocols for no answer, and does not wait for ever', async () => {
    vi.mocked(isPublicAddress).mockReturnValue(true);
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    expect(await post('/switch')).toBeNull();
  });

  it('waits ten seconds for an answer, and no longer', async () => {
    vi.mocked(isPublicAddress).mockReturnValue(true);
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    const cut = AbortSignal.abort();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(cut);
    expect(await post('/silent')).toBeNull();
    expect(timeout).toHaveBeenCalledWith(10_000);
  });

  it('takes no answer from a server whose certificate it does not trust', async () => {
    vi.mocked(isPublicAddress).mockReturnValue(true);
    expect(await post('/ok')).toBeNull();
    expect(got).toEqual([]);
  });

  it('sends the message, follows no redirect, and stops reading an endless answer', async () => {
    vi.mocked(isPublicAddress).mockReturnValue(true);
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    expect(await post('/ok')).toBe(204);
    expect(got).toEqual([{ path: '/ok', id: 'm1', body: '{"é":1}' }]);
    expect(await post('/moved')).toBe(302);
    expect(got.map(({ path }) => path)).toEqual(['/ok', '/moved']);
    expect(await post('/endless')).toBe(200);
    await vi.waitFor(() => expect(endlessClosed).toBe(true));
  });
});
