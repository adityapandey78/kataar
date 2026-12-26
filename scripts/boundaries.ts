import { posix } from 'node:path';

// Which part of the code may import which. See docs/architecture.md.

/** Source by path from the repository root, such as `apps/api/src/main.ts`. */
export type Sources = Record<string, string>;

interface Place {
  app: string;
  /** `common`, `config`, `modules`, `worker`, `operator`, `app` (the storefront's routes) or a file at the root of `src`. */
  area: string;
  module: string | null;
  isDomain: boolean;
  /** Only constants or types, so that anything of the same module may use it. */
  isPlain: boolean;
}

const ROOT = /^apps\/(api|web)\/src\//;
/** Packages stand alone: `shared` also runs in the browser, and `sdk` in other people's software. */
const PACKAGE = /^packages\/(\w+)\/src\//;
/** The demo plays the API, so it speaks its words and has its description. */
const PACKAGE_MAY_IMPORT: Record<string, string[]> = {
  demo: ['@kataar/shared', '@kataar/sdk/openapi.json'],
};
/** Small enough to run without a build, and to move to the edge: it shares nothing with the API but `@kataar/shared`. */
const GATE = 'apps/gate/';
const IMPORT =
  /(?:^|\n)\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?'([^']+)'|\bimport\('([^']+)'\)/g;

/** Areas that must not know who uses them, and what they may import besides themselves. */
const MAY_IMPORT: Record<string, string[]> = {
  common: ['common', 'config'],
  config: ['config', 'common'],
  modules: ['modules', 'common', 'config'],
  worker: ['worker', 'common', 'config'],
  openapi: ['openapi', 'modules', 'common', 'config'],
  operator: ['operator', 'modules', 'common', 'config'],
};
/** These also run in plain Node (`pnpm demo`, the browser tests' API, the SDK), which does not know `@/`. */
const RUN_BY_NODE =
  /^(packages\/|apps\/(gate\/|web\/(demo\/|e2e\/(venues|addresses)\.ts$)|api\/test\/(browser-stack|containers|fakes\/(payment-providers|turnstile))\.ts$))/;
/** The only common code business rules may use: no framework, database or network. */
const DOMAIN_MAY_USE =
  /\/common\/(constants|types|helpers|errors\/domain-error|events\/domain-events|mail\/mail\.service)\b/;

/** Libraries that only calculate. */
const PURE_LIBRARIES = ['@kataar/shared', 'date-fns', 'es-toolkit'];
/** `common/helpers` is used by business rules, so it keeps to what they may use. */
const BUSINESS_RULES = /\/domain\/|^apps\/api\/src\/common\/helpers\//;

/** Where a type may stand besides `types/`: constants name their own values, and a table is its own type. `app/` holds routes. */
const MAY_HOLD_TYPES =
  /\/(types|contracts|constants|schema|app|stories|domain-events)\/|\.(spec|stories|d)\.tsx?$|generated/;
/** Up to the first empty line. */
const TYPE = /^(?:export )?(?:interface|type) (\w+)(?:[^\n]*\n(?!\n))*[^\n]*/gm;
/** `=== 'paid'`, `'paid' !==` and `case 'paid':`. The name of a field (`key === 'id'`) is no such word. */
const COMPARED_WORD =
  /(?<!\b(?:key|field)) [!=]== '([A-Za-z][\w.-]+)'|'([A-Za-z][\w.-]+)' [!=]== |\bcase '([^']+)':/g;
/** What the browser, Node and the language call things. They never change, and everybody knows them. */
const PLATFORM_WORDS = new Set([
  'AbortError',
  'ENOENT',
  '_blank',
  'click',
  'email',
  'fulfilled',
  'h1',
  'hidden',
  'linux',
  'navigate',
  'pointerup',
  'production',
  'rejected',
  'sticky',
  'visible',
]);

export const findViolations = (sources: Sources): string[] => {
  const violations: string[] = [];

  for (const [file, source] of Object.entries(sources)) {
    violations.push(...misplacedTypes(file, source), ...bareWords(file, source));
    const root = PACKAGE.exec(file);
    if (root) {
      if (!file.includes('.spec.')) {
        violations.push(...packageViolations(file, source, root));
      }
      continue;
    }
    if (file.startsWith(GATE)) {
      for (const specifier of importsOf(source)) {
        if (!isInGate(file, specifier)) {
          violations.push(`${file}: the gate may not import ${specifier}`);
        }
      }
    }
    if (!RUN_BY_NODE.test(file)) {
      for (const specifier of importsOf(source)) {
        if (specifier.startsWith('.')) {
          violations.push(`${file}: import ${specifier} from the source root, with @/`);
        }
      }
    }
    const from = placeOf(file);
    if (!from) {
      continue;
    }
    const isTest = file.includes('.spec.');
    if (isTest && !file.includes('/__test__/')) {
      violations.push(`${file}: tests belong in a __test__ folder`);
    }
    if (isTest) {
      continue;
    }

    for (const specifier of importsOf(source)) {
      const target = targetOf(file, specifier);
      if (from.isDomain && !domainMayImport(from, target, specifier)) {
        violations.push(`${file}: domain code may not import ${specifier}`);
      }
      const to = target && placeOf(target);
      if (!to) {
        continue;
      }
      const allowed = MAY_IMPORT[from.area];
      if (allowed && !allowed.includes(to.area)) {
        violations.push(`${file}: ${from.area} may not import ${to.area} (${specifier})`);
      }
      if (!from.module || !to.module || from.module === to.module) {
        continue;
      }
      // The storefront's modules are pages: what two of them need belongs in common.
      if (from.app === 'web') {
        violations.push(`${file}: module ${from.module} may not import module ${to.module}`);
      }
    }
  }

  const loop = findLoop(apiModuleUses(sources));
  if (loop) {
    violations.push(`modules import each other in a loop: ${loop.join(' -> ')}`);
  }
  return [...violations, ...tablesWithSeveralWriters(sources)];
};

/** For each API module, the other modules it imports. */
export const apiModuleUses = (sources: Sources): Map<string, Set<string>> => {
  const uses = new Map<string, Set<string>>();
  for (const [file, source] of Object.entries(sources)) {
    const from = placeOf(file);
    if (from?.app !== 'api' || !from.module || file.includes('.spec.')) {
      continue;
    }
    for (const specifier of importsOf(source)) {
      const target = targetOf(file, specifier);
      const module = target && placeOf(target)?.module;
      if (module && module !== from.module) {
        uses.set(from.module, (uses.get(from.module) ?? new Set()).add(module));
      }
    }
  }
  return uses;
};

const misplacedTypes = (file: string, source: string): string[] =>
  !file.includes('/src/') || file.startsWith('packages/sdk/') || MAY_HOLD_TYPES.test(file)
    ? []
    : [...source.matchAll(TYPE)]
        .filter(([declaration]) => !/\btypeof\b/.test(declaration))
        .map(([, name]) => `${file}: type ${name} belongs in the types folder of its module`);

const bareWords = (file: string, source: string): string[] =>
  !file.includes('/src/') || /\.(spec|stories)\.tsx?$/.test(file)
    ? []
    : source
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)|\btypeof [\w.()[\]!?]+ [!=]==/.test(line))
        .flatMap((line) => [...line.matchAll(COMPARED_WORD)])
        .map(([, right, left, branch]) => right ?? left ?? branch ?? '')
        .filter((word) => !PLATFORM_WORDS.has(word))
        .map((word) => `${file}: '${word}' needs a constant`);

const packageViolations = (
  file: string,
  source: string,
  [root, name = '']: RegExpExecArray,
): string[] =>
  importsOf(source)
    .filter(
      (specifier) =>
        !targetOf(file, specifier)?.startsWith(root) &&
        !PACKAGE_MAY_IMPORT[name]?.includes(specifier),
    )
    .map((specifier) => `${file}: the ${name} package may not import ${specifier}`);

// ponytail: sees drizzle's insert, update and delete, not SQL written by hand (stockEvent's insert into event_seats);
// parse those strings too if a module starts writing its tables that way.
const tablesWithSeveralWriters = (sources: Sources): string[] => {
  const tables = new Set(
    Object.values(sources).flatMap((source) =>
      [...source.matchAll(/export const (\w+) = pgTable\(/g)].map((match) => match[1]),
    ),
  );
  const writers = new Map<string, Set<string>>();
  for (const [file, source] of Object.entries(sources)) {
    const module = placeOf(file)?.module;
    if (!module || file.includes('.spec.')) {
      continue;
    }
    for (const [, table = ''] of source.matchAll(/\.(?:insert|update|delete)\((\w+)\)/g)) {
      if (tables.has(table)) {
        writers.set(table, (writers.get(table) ?? new Set()).add(module));
      }
    }
  }
  return [...writers]
    .filter(([, modules]) => modules.size > 1)
    .map(
      ([table, modules]) =>
        `table ${table} is changed by several modules: ${[...modules].toSorted().join(', ')}`,
    );
};

const importsOf = (source: string): string[] =>
  [...source.matchAll(IMPORT)].flatMap((match) => match[1] ?? match[2] ?? []);

const isInGate = (file: string, specifier: string) =>
  !specifier.startsWith('@/') && (targetOf(file, specifier)?.startsWith(GATE) ?? true);

/** The imported path from the repository root, or null for a package. `@/` is the source root of the file's own app. */
const targetOf = (file: string, specifier: string): string | null => {
  const app = ROOT.exec(file)?.[1];
  if (app && specifier.startsWith('@/')) {
    return `apps/${app}/src/${specifier.slice(2)}`;
  }
  return specifier.startsWith('.') ? posix.join(posix.dirname(file), specifier) : null;
};

const placeOf = (path: string): Place | null => {
  const app = ROOT.exec(path)?.[1];
  if (!app) {
    return null;
  }
  const [area = '', name] = path.replace(ROOT, '').split('/');
  return {
    app,
    area,
    module: area === 'modules' ? (name ?? null) : null,
    isDomain: BUSINESS_RULES.test(path),
    isPlain: /\/(constants|types)\//.test(path),
  };
};

const domainMayImport = (from: Place, target: string | null, specifier: string): boolean => {
  if (target === null) {
    return specifier.startsWith('node:') || PURE_LIBRARIES.includes(specifier);
  }
  const to = placeOf(target);
  return (
    DOMAIN_MAY_USE.test(target) ||
    (to !== null &&
      (to.isDomain || to.isPlain) &&
      to.area === from.area &&
      to.module === from.module)
  );
};

const findLoop = (uses: Map<string, Set<string>>): string[] | null => {
  const done = new Set<string>();
  const visit = (name: string, path: string[]): string[] | null => {
    if (path.includes(name)) {
      return [...path.slice(path.indexOf(name)), name];
    }
    if (done.has(name)) {
      return null;
    }
    for (const next of uses.get(name) ?? []) {
      const loop = visit(next, [...path, name]);
      if (loop) {
        return loop;
      }
    }
    done.add(name);
    return null;
  };
  for (const name of uses.keys()) {
    const loop = visit(name, []);
    if (loop) {
      return loop;
    }
  }
  return null;
};
