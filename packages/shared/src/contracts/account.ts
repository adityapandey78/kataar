import type { OrgRole, Permission } from '../constants/access.ts';
import type { Preferences } from '../constants/preferences.ts';

export interface Membership {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
}

/** Everything the organizer app needs to know about who is using it. */
export interface AccountView {
  user: { id: string; name: string; email: string };
  /** False for someone who has only ever signed in with a code or a passkey. */
  hasPassword: boolean;
  preferences: Preferences;
  organizations: Membership[];
  /** The organization this session acts in. Null until they create, join or choose one. */
  active: (Membership & { permissions: readonly Permission[] }) | null;
}

export interface TeamView {
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    role: OrgRole;
    joinedAt: Date;
  }[];
  /** Sent, not yet accepted and not expired. */
  invitations: { id: string; email: string; role: OrgRole; expiresAt: Date }[];
}
