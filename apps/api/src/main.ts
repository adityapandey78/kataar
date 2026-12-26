import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '@/app.module.js';
import { configureApp, createHttpAdapter } from '@/app.setup.js';
import { loadEnv } from '@/config/env.js';

const env = loadEnv();
const app = await NestFactory.create<NestFastifyApplication>(AppModule, createHttpAdapter(env), {
  // Webhook signatures are checked over the exact bytes received.
  rawBody: true,
});
configureApp(app);
// In a container nobody else ends the process once everything is closed
app.enableShutdownHooks([], { useProcessExit: true });
await app.listen({ port: env.PORT, host: '0.0.0.0' });
