import { mapValues, sumBy } from 'es-toolkit';

export const addUp = <Figure extends string>(
  zero: Record<Figure, number>,
  parts: Record<NoInfer<Figure>, number>[],
): Record<Figure, number> =>
  mapValues(zero, (_zero, figure) => sumBy(parts, (part) => part[figure]));
