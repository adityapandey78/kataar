import type { Language } from '@kataar/shared';

const names = new Intl.DisplayNames('en-IN', { type: 'language' });
export const languageName = (language: Language): string => names.of(language) ?? language;

/** "Hindi, English and Tamil" */
export const languagesInWords = (languages: Language[]): string => new Intl.ListFormat('en-IN').format(languages.map(languageName));
