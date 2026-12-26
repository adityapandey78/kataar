import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOOK = '.claude/hooks/check.ts';

const runHook = (moment: string, event: object, folder = ROOT) =>
  spawnSync('node', [HOOK, moment], {
    cwd: folder,
    input: JSON.stringify(event),
    encoding: 'utf8',
  });

test("Claude's checks run, and do not end in an error of their own that nobody sees", () => {
  const edit = runHook('edit', {});
  assert.deepEqual([edit.status, edit.stderr], [0, '']);
  assert.equal(runHook('stop', { stop_hook_active: true }).status, 0);
  assert.match(runHook('lunch', {}).stderr, /Usage/);
});

test('what a check finds goes back to Claude, without the warnings', () => {
  const folder = `${ROOT}.turbo/tmp/check-hook-test`;
  try {
    mkdirSync(`${folder}/scripts`, { recursive: true });
    cpSync(ROOT + HOOK, `${folder}/${HOOK}`);
    writeFileSync(
      `${folder}/scripts/check-boundaries.ts`,
      `console.log('a.ts:1:1: warning a rule'); console.log('a.ts: wrong import'); process.exit(1);`,
    );
    const { status, stderr } = runHook('edit', {}, folder);
    // Only 2 sends it back
    assert.equal(status, 2);
    assert.match(stderr, /wrong import/);
    assert.doesNotMatch(stderr, /a rule/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
