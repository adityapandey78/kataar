const ADDRESSES = ['API_URL', 'GATE_URL', 'WEB_URL'] as const;

/** On a laptop each has a fallback. On a server that would send every visitor to their own computer. */
export const missingAddresses = (env: Record<string, string | undefined>): string[] =>
  env.NODE_ENV === 'production' ? ADDRESSES.filter((name) => !env[name]) : [];
