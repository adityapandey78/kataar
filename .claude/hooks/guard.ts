// Asked before every file change and command (.claude/settings.json). Exit code 2 refuses it and tells Claude why.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { refusal } from '../../scripts/guard.ts';

const { tool_name, tool_input } = JSON.parse(readFileSync(0, 'utf8')) as {
  tool_name: string;
  tool_input: Parameters<typeof refusal>[1];
};
const why = refusal(
  tool_name,
  tool_input,
  fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''),
);
if (why) {
  process.stderr.write(
    `${why} CLAUDE.md, "Where work may happen", says so. Do not look for another way: ask.`,
  );
  process.exit(2);
}
