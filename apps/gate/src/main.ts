import { Redis } from 'ioredis';
import { importTokenKey } from '@kataar/shared';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { Rooms } from './rooms.ts';

const { GATE_PORT, GATE_SECRET, VALKEY_URL, WEB_URL } = loadConfig();
const valkey = new Redis(VALKEY_URL, { maxRetriesPerRequest: 2 });
const now = () => Date.now();
const rooms = new Rooms({ valkey, now, onError: (error) => app.log.error(error) });
const isReady = () =>
  valkey.ping().then(
    () => true,
    () => false,
  );
const app = await buildApp({
  rooms,
  key: await importTokenKey(GATE_SECRET),
  webUrl: WEB_URL,
  now,
  isReady,
  logger: true,
});
valkey.on('error', (error) => app.log.warn(error));

rooms.start();
await app.listen({ port: GATE_PORT, host: '0.0.0.0' });

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    await app.close();
    await rooms.stop();
    await valkey.quit();
  });
}
