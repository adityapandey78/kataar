import { ValidationPipe } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ENV, type Env } from './config/env.js';

/** App-wide settings shared by the server entry point and the tests. */
export function configureApp(app: NestFastifyApplication): void {
  const env = app.get<Env>(ENV);
  app.enableCors({ origin: [env.WEB_URL], credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
}
