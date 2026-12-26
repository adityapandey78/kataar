import type { Account } from '@/common/types/services';

export const findOrganization = (account: Account | null) =>
  account?.active ?? account?.organizations[0] ?? null;
