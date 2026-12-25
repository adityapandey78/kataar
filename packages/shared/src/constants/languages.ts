import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

/** What is spoken or sung at an event: the languages of India's constitution that have a two-letter code, a few more that fill halls, and English. */
export const LANGUAGE = {
  ENGLISH: 'en',
  HINDI: 'hi',
  ASSAMESE: 'as',
  BHOJPURI: 'bho',
  BENGALI: 'bn',
  GUJARATI: 'gu',
  KANNADA: 'kn',
  KONKANI: 'kok',
  KASHMIRI: 'ks',
  MALAYALAM: 'ml',
  MARATHI: 'mr',
  NEPALI: 'ne',
  ODIA: 'or',
  PUNJABI: 'pa',
  SANSKRIT: 'sa',
  SINDHI: 'sd',
  TAMIL: 'ta',
  TELUGU: 'te',
  URDU: 'ur',
} as const;
export type Language = ValueOf<typeof LANGUAGE>;
export const LANGUAGES = valuesOf(LANGUAGE);
