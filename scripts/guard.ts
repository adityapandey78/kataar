import { resolve, sep } from 'node:path';

const REPOSITORY = 'adityapandey78/kataar';
const WRITERS = new Set(['Edit', 'Write', 'NotebookEdit']);

/**
 * Why Claude may not do this, or null. The rule is in CLAUDE.md, "Where work may happen".
 * It stops mistakes, not somebody who wants around it: a program can still write anywhere. `git` itself refuses the rest (`.githooks`).
 */
export const refusal = (
  tool: string,
  input: { file_path?: string; notebook_path?: string; command?: string },
  root: string,
): string | null => {
  if (WRITERS.has(tool)) {
    const file = resolve(root, input.file_path ?? input.notebook_path ?? '');
    return file.startsWith(root + sep) ? null : `${file} is outside this project.`;
  }
  for (const command of (input.command ?? '').split(/&&|\|\||[;|\n]/).map((part) => part.trim())) {
    const why = refusedCommand(command);
    if (why) {
      return why;
    }
  }
  return null;
};

const refusedCommand = (command: string): string | null => {
  if (/\bgit\b.*\bremote\s+(add|set-url|rename|remove|rm)\b/.test(command)) {
    return 'The remote stays as it is.';
  }
  if (
    /\bgh\s+(repo\s+(create|edit|delete|fork|rename|archive)|gist|secret|auth\s+(login|token|refresh))\b/.test(
      command,
    )
  ) {
    return "The repository's settings, gists and accounts are the owner's.";
  }
  if (/\bgh\s+pr\s+merge\b/.test(command)) {
    return 'Only the owner merges.';
  }
  const repository = /\bgh\b.*(?:--repo|-R)[ =]+["']?([^\s"']+)/.exec(command)?.[1];
  if (repository && repository !== REPOSITORY) {
    return `Pull requests go to ${REPOSITORY} only.`;
  }

  const push = /\bgit\b(?:\s+-\S+(?:\s+\S+)?)*\s+push\b(.*)/.exec(command)?.[1];
  if (push === undefined) {
    return null;
  }
  if (/(^|\s)(--force\S*|-f|--mirror|--delete|-d)\b/.test(push)) {
    return 'No force, mirror or delete on the remote.';
  }
  const [remote = 'origin', ...branches] = push
    .split(/\s+/)
    .filter((word) => word && !word.startsWith('-'));
  if (remote !== 'origin') {
    return `Pushes go to origin only (${REPOSITORY}).`;
  }
  return branches.some((branch) => /(^|:)(refs\/heads\/)?master$/.test(branch))
    ? 'Nothing goes to master except through a pull request.'
    : null;
};
