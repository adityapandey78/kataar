import type { Language } from '@kataar/shared';

/** Written out, because Chrome has no name for some of them where Node has one (`Intl.DisplayNames` says "ks" for Kashmiri). */
const NAMES: Readonly<Record<Language, string>> = {
  en: 'English',
  hi: 'Hindi',
  as: 'Assamese',
  bho: 'Bhojpuri',
  bn: 'Bangla',
  gu: 'Gujarati',
  kn: 'Kannada',
  kok: 'Konkani',
  ks: 'Kashmiri',
  ml: 'Malayalam',
  mr: 'Marathi',
  ne: 'Nepali',
  or: 'Odia',
  pa: 'Punjabi',
  sa: 'Sanskrit',
  sd: 'Sindhi',
  ta: 'Tamil',
  te: 'Telugu',
  ur: 'Urdu',
};
export const languageName = (language: Language): string => NAMES[language];

/** "Hindi, English and Tamil" */
export const languagesInWords = (languages: Language[]): string =>
  new Intl.ListFormat('en-IN').format(languages.map(languageName));
