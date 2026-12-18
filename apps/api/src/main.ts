import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { ENV, type Env } from './config/env.js';

const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
  // Webhook signatures are checked over the exact bytes received.
  rawBody: true,
});
configureApp(app);
app.enableShutdownHooks();
await app.listen({ port: app.get<Env>(ENV).PORT, host: '0.0.0.0' });
