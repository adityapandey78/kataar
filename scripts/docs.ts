import { posix } from 'node:path';

// Whether what the documents say about the code is still true. See docs/architecture.md.

/** Links, and paths in backticks, that point at nothing. */
export const missingPaths = (
  file: string,
  text: string,
  exists: (path: string) => boolean,
): string[] => {
  const links = [...text.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1] ?? '')
    .filter((link) => !/^([a-z]+:|#)/.test(link))
    .map((link) => posix.join(posix.dirname(file), link.replace(/#.*/, '')));
  const paths = [
    ...text.matchAll(/`((?:apps|packages|docs|scripts|infra|load|\.claude)\/[^`\s]*)`/g),
  ]
    .map((match) => (match[1] ?? '').replace(/:\d+$/, '').replace(/\/$/, ''))
    .filter((path) => !/[*<{]/.test(path));
  return [...links, ...paths]
    .filter((path) => !exists(path))
    .map((path) => `${file}: ${path} does not exist`);
};

/** Compares a Mermaid flowchart (`store --> auth & tickets`) with the imports in the code, both ways. */
export const diagramProblems = (text: string, uses: Map<string, Set<string>>): string[] => {
  const drawn = new Set(
    [...text.matchAll(/^ *(\w+) --> (.+)$/gm)].flatMap(([, from, to = '']) =>
      to.split('&').map((name) => `${from} --> ${name.trim()}`),
    ),
  );
  const real = new Set(
    [...uses].flatMap(([from, to]) => [...to].map((name) => `${from} --> ${name}`)),
  );
  return [
    ...[...real]
      .filter((edge) => !drawn.has(edge))
      .map((edge) => `missing from the diagram: ${edge}`),
    ...[...drawn]
      .filter((edge) => !real.has(edge))
      .map((edge) => `in the diagram but not in the code: ${edge}`),
  ];
};
