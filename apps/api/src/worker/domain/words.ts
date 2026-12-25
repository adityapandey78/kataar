/** Minor units to text, with as many decimals as the currency has (2 for INR, 0 for JPY). */
export function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}
