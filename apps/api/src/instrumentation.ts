// Loaded with `node --import` before the app so every library is instrumented from its first import.
// Exporter endpoint and service name come from the standard OTEL_* environment variables.
import { register } from 'node:module';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { holdsSecret } from '@/common/http/secret-paths.js';
import { WEBHOOK_USER_AGENT } from '@/common/webhooks/user-agent.js';

// ESM modules can only be patched through a loader hook.
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

const sdk = new NodeSDK({
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false },
      // An organizer's webhook address may hold a token, and the link of a performer is one. They have no place in a trace
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: ({ url }) => holdsSecret(url),
        ignoreOutgoingRequestHook: ({ headers }) =>
          !!headers && 'user-agent' in headers && headers['user-agent'] === WEBHOOK_USER_AGENT,
      },
    }),
  ],
});
sdk.start();

process.once('SIGTERM', () => {
  void sdk.shutdown();
});
