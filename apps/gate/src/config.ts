import { z } from 'zod';

const schema = z.object({
  GATE_PORT: z.coerce.number().int().positive().default(4200),
  WEB_URL: z.url(),
  VALKEY_URL: z.url(),
  /** The same as the API's: they sign notes for each other with it. */
  GATE_SECRET: z.string().min(32),
});
export type Config = z.infer<typeof schema>;

export const loadConfig = (source: NodeJS.ProcessEnv = process.env): Config => {
  const parsed = schema.safeParse(source);
  if (parsed.success) {
    return parsed.data;
  }
  throw new Error(
    `Invalid environment: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`,
  );
};
