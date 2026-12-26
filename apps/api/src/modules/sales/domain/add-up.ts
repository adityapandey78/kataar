import { mapValues, sumBy } from 'es-toolkit';

/** The sum of every figure that `zero` names. What else the parts say is left out. */
export const addUp = <Figure extends string>(
  zero: Record<Figure, number>,
  parts: Record<NoInfer<Figure>, number>[],
): Record<Figure, number> =>
  mapValues(zero, (_zero, figure) => sumBy(parts, (part) => part[figure]));
