// Loaded with `node --import` before the app so every library is instrumented from its first import.
// Exporter endpoint and service name come from the standard OTEL_* environment variables.
import { register } from 'node:module';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { NodeSDK } from '@opentelemetry/sdk-node';

// ESM modules can only be patched through a loader hook.
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

const sdk = new NodeSDK({
  instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false } })],
});
sdk.start();

process.once('SIGTERM', () => {
  void sdk.shutdown();
});
