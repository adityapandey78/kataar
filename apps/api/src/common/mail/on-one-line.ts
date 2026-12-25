/** A row whose texts each stay on one line and command no terminal: what somebody else wrote cannot pass for a line of ours. */
export const onOneLine = <Row extends object>(row: Row): Row =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]: [string, unknown]) => [
      key,
      typeof value === 'string' ? value.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ') : value,
    ]),
  ) as Row;
