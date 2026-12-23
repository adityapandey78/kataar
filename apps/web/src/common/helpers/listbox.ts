export interface Option {
  value: string;
  label: string;
  note?: string;
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** The options that hold what was typed, those that begin with it first. */
export function matching(options: Option[], typed: string): Option[] {
  const wanted = plain(typed);
  if (!wanted) return options;
  const found = options.filter(({ label, note }) => plain(`${label} ${note ?? ''}`).includes(wanted));
  const begins = ({ label }: Option) => plain(label).startsWith(wanted);
  return [...found.filter(begins), ...found.filter((option) => !begins(option))];
}

/** The same, and at the end what was typed itself, unless the list has it already. */
export function matchingOrOwn(options: Option[], typed: string): Option[] {
  const own = typed.trim();
  const found = matching(options, typed);
  if (!own || options.some(({ label }) => plain(label) === plain(own))) return found;
  return [...found, { value: own, label: `Use '${own}'` }];
}

/** Where typing letters on a list leads. One letter pressed again and again goes through everything that begins with it. */
export function typedTo(options: Option[], active: number, typed: string): number {
  const same = [...typed].every((letter) => letter === typed[0]);
  const wanted = plain(same ? (typed[0] ?? '') : typed);
  if (!wanted) return active;
  const start = same ? active + 1 : Math.max(active, 0);
  for (let step = 0; step < options.length; step++) {
    const at = (start + step) % options.length;
    if (plain(options[at]!.label).startsWith(wanted)) return at;
  }
  return active;
}

const PAGE = 8;

/** Where a key leads in a list, or null when the key does not move. */
export function movedTo(key: string, active: number, count: number): number | null {
  const last = count - 1;
  const within = (index: number) => Math.min(Math.max(index, 0), last);
  switch (key) {
    case 'ArrowDown':
      return within(active + 1);
    case 'ArrowUp':
      return within(active - 1);
    case 'PageDown':
      return within(active + PAGE);
    case 'PageUp':
      return within(active - PAGE);
    case 'Home':
      return within(0);
    case 'End':
      return within(last);
    default:
      return null;
  }
}
