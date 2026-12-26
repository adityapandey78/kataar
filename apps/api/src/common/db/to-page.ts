/** `rows` holds one more than the page may show, if there is one: that is how we know that another page follows. */
export const toPage = <Row extends { id: string }>(
  rows: Row[],
  limit: number,
): { page: Row[]; nextCursor: string | null } => {
  const page = rows.slice(0, limit);
  return { page, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
};
