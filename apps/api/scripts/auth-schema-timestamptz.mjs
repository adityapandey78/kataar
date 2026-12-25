// The auth CLI emits `timestamp without time zone`; Kataar stores every instant as timestamptz.
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'src/common/db/schema/auth.ts';
const source = readFileSync(file, 'utf8');
writeFileSync(
  file,
  source.replace(/timestamp\("([a-z_]+)"\)/g, 'timestamp("$1", { withTimezone: true })'),
);
