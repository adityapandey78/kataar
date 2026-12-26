import { type Language, LANGUAGE } from '@kataar/shared';
import { formatList } from '@/common/helpers/format';

/** Written out, because Chrome has no name for some of them where Node has one (`Intl.DisplayNames` says "ks" for Kashmiri). */
const NAMES: Readonly<Record<Language, string>> = {
  [LANGUAGE.ENGLISH]: 'English',
  [LANGUAGE.HINDI]: 'Hindi',
  [LANGUAGE.ASSAMESE]: 'Assamese',
  [LANGUAGE.BHOJPURI]: 'Bhojpuri',
  [LANGUAGE.BENGALI]: 'Bangla',
  [LANGUAGE.GUJARATI]: 'Gujarati',
  [LANGUAGE.KANNADA]: 'Kannada',
  [LANGUAGE.KONKANI]: 'Konkani',
  [LANGUAGE.KASHMIRI]: 'Kashmiri',
  [LANGUAGE.MALAYALAM]: 'Malayalam',
  [LANGUAGE.MARATHI]: 'Marathi',
  [LANGUAGE.NEPALI]: 'Nepali',
  [LANGUAGE.ODIA]: 'Odia',
  [LANGUAGE.PUNJABI]: 'Punjabi',
  [LANGUAGE.SANSKRIT]: 'Sanskrit',
  [LANGUAGE.SINDHI]: 'Sindhi',
  [LANGUAGE.TAMIL]: 'Tamil',
  [LANGUAGE.TELUGU]: 'Telugu',
  [LANGUAGE.URDU]: 'Urdu',
};
export const languageName = (language: Language): string => NAMES[language];

export const languagesInWords = (languages: Language[]): string =>
  formatList(languages.map(languageName));
