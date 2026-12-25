/** What is spoken or sung at an event: the languages of India's constitution that have a two-letter code, a few more that fill halls, and English. */
export const LANGUAGES = [
  'en',
  'hi',
  'as',
  'bho',
  'bn',
  'gu',
  'kn',
  'kok',
  'ks',
  'ml',
  'mr',
  'ne',
  'or',
  'pa',
  'sa',
  'sd',
  'ta',
  'te',
  'ur',
] as const;
export type Language = (typeof LANGUAGES)[number];
