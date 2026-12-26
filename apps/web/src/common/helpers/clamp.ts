/** As in CSS, `low` wins where there is no room between the two. */
export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, high));
