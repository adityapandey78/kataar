// Used only by `pnpm auth:schema` to generate the auth tables. The running API builds auth in AuthModule.
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '@/common/db/schema/index.js';
import { createAuth } from '@/modules/auth/services/auth.js';

const unused = () => Promise.resolve();

export const auth = createAuth({
  env: {
    NODE_ENV: 'development',
    API_URL: 'http://localhost',
    WEB_URL: 'http://localhost',
    BETTER_AUTH_SECRET: 'schema-generation-only-0123456789',
  },
  db: drizzle.mock({ schema }),
  storage: {
    get: () => Promise.resolve(null),
    getAndDelete: () => Promise.resolve(null),
    increment: () => Promise.resolve(1),
    set: unused,
    delete: unused,
  },
  sendMail: unused,
  recordAudit: unused,
  onRenamed: unused,
});
