import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Redis } from 'ioredis';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { registerHttpProtections } from '@/common/http/http-protections.js';
import { RefuseNulPipe } from '@/common/validation/refuse-nul.pipe.js';
import { ENV, type Env } from '@/config/env.js';

export const createHttpAdapter = ({ TRUSTED_PROXIES }: Pick<Env, 'TRUSTED_PROXIES'>) =>
  new FastifyAdapter({ trustProxy: TRUSTED_PROXIES ?? false });

export const configureApp = (app: NestFastifyApplication): void => {
  const env = app.get<Env>(ENV);
  registerHttpProtections(app.getHttpAdapter().getInstance(), env, app.get<Redis>(VALKEY));
  // Fastify's own default leaves out everything but GET, HEAD and POST.
  app.enableCors({
    origin: [env.WEB_URL],
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  app.useGlobalPipes(
    new RefuseNulPipe(),
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
};
