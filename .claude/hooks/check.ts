// Runs the project's checks for Claude Code (.claude/settings.json). Exit code 2 sends the output back to Claude.
//   edit: after each file change, the import and table rules only: a half-finished change may fail the others.
//   stop: before Claude says it is done, lint and typecheck, if any file changed.
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

process.chdir(new URL('../..', import.meta.url).pathname);
const event = JSON.parse(readFileSync(0, 'utf8')) as { stop_hook_active?: boolean };

const commandsFor = (moment: string | undefined): string[] => {
  switch (moment) {
    case 'edit':
      return ['node scripts/check-boundaries.ts'];
    case 'stop': {
      // Already sent back once: let Claude explain what it could not fix instead of going round forever.
      const unchanged = execSync('git status --porcelain', { encoding: 'utf8' }) === '';
      return event.stop_hook_active || unchanged ? [] : ['pnpm lint', 'pnpm typecheck'];
    }
    default:
      throw new Error('Usage: check.ts edit|stop');
  }
};

const commands = commandsFor(process.argv[2]);
for (const command of commands) {
  const { status, stdout, stderr } = spawnSync(command, { shell: true, encoding: 'utf8' });
  if (status === 0) {
    continue;
  }
  // Lint has many warnings, and they would push the error out of what is sent back
  const errors = `${stdout}${stderr}`.replaceAll(/^.*: warning .*\n/gm, '');
  process.stderr.write(`${command} failed:\n${errors.slice(-4000)}`);
  process.exit(2);
}
