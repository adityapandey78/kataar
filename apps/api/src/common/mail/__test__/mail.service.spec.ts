import { once } from 'node:events';
import { type AddressInfo, createServer, Socket } from 'node:net';
import { inspect } from 'node:util';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { MailService } from '@/common/mail/mail.service.js';
import type { Env } from '@/config/env.js';

const MAIL = { to: 'buyer@example.com', subject: 'Your tickets', text: 'Two seats' };

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const mailServer = async (onConnection: (socket: Socket) => void): Promise<MailService> => {
  const server = createServer(onConnection).listen(0, '127.0.0.1');
  await once(server, 'listening');
  onTestFinished(() => void server.close());
  return new MailService({
    SMTP_URL: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`,
    MAIL_FROM: 'tickets@example.com',
  } as Env);
};

it('gives up after ten seconds on a mail server that does not greet, since every other mail waits', async () => {
  const connected = Promise.withResolvers<void>();
  const mail = await mailServer((socket) => {
    socket.on('error', () => undefined);
    connected.resolve();
  });
  let waited = 0;
  const sent = mail.send(MAIL).then(
    () => 'sent',
    () => 'given up',
  );
  await connected.promise;
  await vi.waitFor(async () => {
    vi.advanceTimersByTime(1_000);
    waited += 1_000;
    expect(await Promise.race([sent, 'waiting'])).toBe('given up');
  });
  // One or two of them while it still connects
  expect(waited).toBeLessThanOrEqual(12_000);
});

it('gives one that it reached minutes to accept a mail: giving up would send the same mail again', async () => {
  const patience = vi.spyOn(Socket.prototype, 'setTimeout');
  const mail = await mailServer((socket) => socket.destroy());
  await expect(mail.send(MAIL)).rejects.toThrow('closed');

  // The one while it connects comes first
  const [whileMailing] = patience.mock.calls.findLast(([limit]) => limit > 0) ?? [];
  expect(whileMailing).toBeGreaterThanOrEqual(5 * 60_000);
});

it('tells who is turned away by the number of the refusal alone: its words name them, and end in a log', async () => {
  const mail = await mailServer((socket) => {
    socket.write('220 ready\r\n');
    socket.on('data', (said) =>
      socket.write(
        said.toString().startsWith('RCPT')
          ? '550 5.1.1 <buyer@example.com>: nobody of this name\r\n'
          : '250 fine\r\n',
      ),
    );
  });
  const refused: unknown = await mail.send(MAIL).catch((error: unknown) => error);
  expect(refused).toMatchObject({
    responseCode: 550,
    command: 'RCPT TO',
    message: 'The mail server answered 550 to RCPT TO',
  });
  expect(inspect(refused)).not.toContain('buyer@example.com');
});
