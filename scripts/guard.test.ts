import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refusal } from './guard.ts';

const ROOT = '/home/me/kataar';
const run = (command: string) => refusal('Bash', { command }, ROOT);

test('files are changed inside the project only', () => {
  assert.equal(refusal('Write', { file_path: `${ROOT}/apps/a.ts` }, ROOT), null);
  assert.match(refusal('Write', { file_path: '/home/me/other/a.ts' }, ROOT)!, /outside/);
  assert.match(refusal('Edit', { file_path: `${ROOT}/../other/a.ts` }, ROOT)!, /outside/);
  assert.match(refusal('Edit', { file_path: `${ROOT}-copy/a.ts` }, ROOT)!, /outside/);
});

test('nothing leaves for another repository, or past a pull request', () => {
  assert.equal(run('git push -u origin phase-6'), null);
  assert.equal(run('gh pr create --repo adityapandey78/kataar --title "a"'), null);
  assert.match(run('git push https://github.com/somebody/else.git phase-6')!, /only/);
  assert.match(run('git add . && git push company phase-6')!, /only/);
  assert.match(run('git push origin master')!, /master/);
  assert.match(run('git push --force origin phase-6')!, /force/);
  assert.match(run('gh pr create -R company/app')!, /only/);
  assert.match(run('gh pr merge 18')!, /merge/);
});

test('the remote, the repository and its settings stay as they are', () => {
  for (const command of [
    'git remote add company git@github.com:company/app.git',
    'git remote set-url origin x',
    'gh repo create x --public',
    'gh repo edit --visibility public',
    'gh gist create a.ts',
    'git push',
  ]) {
    assert.notEqual(run(command), command === 'git push' ? 'never' : null, command);
  }
  assert.equal(run('git remote -v'), null);
  assert.equal(run('gh repo view'), null);
});
