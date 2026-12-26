import type { Option } from '@/common/types/helpers';

const normalizeForSearch = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

export const findMatches = (options: Option[], typed: string): Option[] => {
  const searchText = normalizeForSearch(typed);
  if (!searchText) {
    return options;
  }
  const found = options.filter(({ label, note }) =>
    normalizeForSearch(`${label} ${note ?? ''}`).includes(searchText),
  );
  const beginsWithIt = ({ label }: Option) => normalizeForSearch(label).startsWith(searchText);
  return [...found.filter(beginsWithIt), ...found.filter((option) => !beginsWithIt(option))];
};

export const findMatchesOrTyped = (options: Option[], typed: string): Option[] => {
  const typedText = typed.trim();
  const found = findMatches(options, typed);
  if (
    !typedText ||
    options.some(({ label }) => normalizeForSearch(label) === normalizeForSearch(typedText))
  ) {
    return found;
  }
  return [...found, { value: typedText, label: `Use '${typedText}'` }];
};
