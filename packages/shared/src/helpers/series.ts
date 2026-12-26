/**
 * The pass to cancel before one more event of its series: whoever has it would otherwise have paid for dates of which none takes place.
 * `beside`: what else of the series has been on sale and is not cancelled. Null: another date is left, or there is no pass.
 */
export const passToCancelFirst = (beside: { id: string; isPass: boolean }[]): string | null =>
  beside.every(({ isPass }) => isPass) ? (beside[0]?.id ?? null) : null;
