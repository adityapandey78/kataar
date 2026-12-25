/** One line for a map or a mail. The city is asked for on its own, so many leave it out of the address, and many do not. */
export const addressLine = ({
  address,
  city,
}: {
  address: string | null;
  city: string | null;
}): string => {
  const line = (address ?? '').replaceAll(/\s+/g, ' ').trim();
  const known = city !== null && line.toLowerCase().includes(city.toLowerCase());
  return [line, known ? null : city].filter(Boolean).join(', ');
};
