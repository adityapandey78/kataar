import type { ValueOf } from '../types/helpers.ts';

/** Every value of a constant, in the order they are written, for a database enum, a validator or a list of choices. */
export const valuesOf = <Constant extends Record<string, string>>(constant: Constant) =>
  Object.values(constant) as [ValueOf<Constant>, ...ValueOf<Constant>[]];
