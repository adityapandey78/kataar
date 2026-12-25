'use client';
import { createContext, use } from 'react';
import type { Permission } from '@kataar/shared';
import type { SignedInAccount } from '@/common/types/hooks';

export const AccountContext = createContext<SignedInAccount | null>(null);

/** The signed-in person and the organization they act for. Only inside `${ROUTE.DASHBOARD}`. */
export const useAccount = (): SignedInAccount & { can(permission: Permission): boolean } => {
  const signedIn = use(AccountContext);
  if (!signedIn) {
    throw new Error('useAccount needs the dashboard layout');
  }
  return { ...signedIn, can: (permission) => signedIn.active.permissions.includes(permission) };
};
