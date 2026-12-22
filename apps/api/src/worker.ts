import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '@/worker/worker.module.js';

// Background work, run as its own process so a slow mail server never touches the buy path.
const worker = await NestFactory.createApplicationContext(WorkerModule);
worker.enableShutdownHooks();
