import { storeSlugProblem } from '@kataar/shared';

const PROBLEM_TEXTS = {
  invalid: 'Use 3 to 40 letters, digits and dashes.',
  reserved: 'We keep that word for Kataar. Try another.',
} as const;

/** An empty one is no mistake until somebody goes on without it. */
export const explainSlugProblem = (slug: string, isMissing: boolean): string | null => {
  if (!slug) {
    return isMissing ? 'Type an address for your store.' : null;
  }
  const problem = storeSlugProblem(slug);
  return problem && PROBLEM_TEXTS[problem];
};
