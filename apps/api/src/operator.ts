import 'reflect-metadata';
import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { HELP, readCommand } from '@/operator/domain/command.js';
import { OperatorModule } from '@/operator/operator.module.js';
import { OperatorService } from '@/operator/services/operator.service.js';

// What somebody at Kataar decides about organizers and events: `pnpm operator`. Its own process, so that no route leads to it.
const command = readCommand(process.argv.slice(2));
if (!command) {
  process.stdout.write(HELP);
  process.exitCode = 1;
} else {
  const app = await NestFactory.createApplicationContext(OperatorModule, { logger: ['error'] });
  try {
    process.stdout.write(`${await app.get(OperatorService).run(command)}\n`);
  } catch (error) {
    if (!(error instanceof HttpException)) throw error;
    process.stdout.write(`${error.message}\n`);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}
