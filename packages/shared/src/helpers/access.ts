import { ORG_ROLES, ROLE_PERMISSIONS, type OrgRole, type Permission } from '../constants/access.ts';

export const roleHasPermission = (role: OrgRole, permission: Permission): boolean =>
  ROLE_PERMISSIONS[role].includes(permission);

export const isOrgRole = (value: string): value is OrgRole =>
  (ORG_ROLES as readonly string[]).includes(value);
