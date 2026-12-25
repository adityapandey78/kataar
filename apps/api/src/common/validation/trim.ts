import { Transform } from 'class-transformer';

/** Trims a string before validation runs, so "   " fails a minimum-length check and stored names never carry stray spaces. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
