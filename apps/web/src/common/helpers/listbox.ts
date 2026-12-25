import type { Icon } from '@/common/components/icons';

export interface Option {
  value: string;
  label: string;
  note?: string;
  /** Only where the choices stand as tiles. */
  Icon?: Icon;
}

/** As it is compared: without accents, capitals and spaces around it. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** The options that hold what was typed, those that begin with it first. */
export const matching = (options: Option[], typed: string): Option[] => {
  const wanted = plain(typed);
  if (!wanted) {
    return options;
  }
  const found = options.filter(({ label, note }) =>
    plain(`${label} ${note ?? ''}`).includes(wanted),
  );
  const begins = ({ label }: Option) => plain(label).startsWith(wanted);
  return [...found.filter(begins), ...found.filter((option) => !begins(option))];
};

/** The same, and at the end what was typed itself, unless the list has it already. */
export const matchingOrOwn = (options: Option[], typed: string): Option[] => {
  const own = typed.trim();
  const found = matching(options, typed);
  if (!own || options.some(({ label }) => plain(label) === plain(own))) {
    return found;
  }
  return [...found, { value: own, label: `Use '${own}'` }];
};
