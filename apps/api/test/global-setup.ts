import type { TestProject } from 'vitest/node';
import { startStores } from '@test/containers.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    ownerDatabaseUrl: string;
    valkeyUrl: string;
  }
}

/** One Postgres and one Valkey for the whole run. */
const setup = async (project: TestProject) => {
  const stores = await startStores();
  project.provide('databaseUrl', stores.databaseUrl);
  project.provide('ownerDatabaseUrl', stores.ownerDatabaseUrl);
  project.provide('valkeyUrl', stores.valkeyUrl);
  return stores.stop;
};

export default setup;
