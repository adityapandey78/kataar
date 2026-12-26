import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '@/worker/worker.module.js';

// Its own process, so a slow mail server never touches the buy path.
const worker = await NestFactory.createApplicationContext(WorkerModule);
// In a container nobody else ends the process once everything is closed
worker.enableShutdownHooks([], { useProcessExit: true });
