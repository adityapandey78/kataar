import { tryGetCurrentAuthEndpointContext } from '@better-auth/core/context';
import { APIError } from 'better-auth/api';
import { createAccessControl } from 'better-auth/plugins/access';
import { organization } from 'better-auth/plugins/organization';
import { defaultStatements } from 'better-auth/plugins/organization/access';
import {
  AUDIT_ACTION,
  AUDIT_ACTOR_TYPE,
  AUDIT_TARGET_TYPE,
  AUTH_ERROR,
  can,
  isOrgRole,
  MAX_ORGANIZATION_NAME,
  ORG_ROLE,
  ORG_ROLES,
  type OrgRole,
  PERMISSION,
  storeSlugProblem,
} from '@kataar/shared';
import type { AuditActor, AuditEventInput } from '@/common/audit/audit.types.js';
import type { MailMessage } from '@/common/mail/mail.service.js';

interface Deps {
  webUrl: string;
  sendMail: (message: MailMessage) => Promise<void>;
  audit: (orgId: string, event: AuditEventInput) => Promise<void>;
  renamed: (orgId: string) => Promise<void>;
  /** Undefined when they are not a member. */
  roleOf: (userId: string, orgId: string) => Promise<string | undefined>;
}

// The API key plugin asks for its own permission on top of ours.
const accessControl = createAccessControl({
  ...defaultStatements,
  apiKey: ['create', 'read', 'update', 'delete'],
});

/** Our permissions in the library's terms, so its own routes follow the same table as ours. */
const libraryRole = (role: OrgRole) =>
  accessControl.newRole({
    organization: can(role, PERMISSION.ORGANIZATION_UPDATE) ? ['update'] : [],
    member: can(role, PERMISSION.TEAM_MANAGE) ? ['create', 'update', 'delete'] : [],
    invitation: can(role, PERMISSION.TEAM_MANAGE) ? ['create', 'cancel'] : [],
    apiKey: can(role, PERMISSION.API_KEY_MANAGE) ? ['create', 'read', 'update', 'delete'] : [],
  });

/** Organizations, their members and invitations: our roles, our limits, and an audit event for every change. */
export const organizationPlugin = ({ webUrl, sendMail, audit, renamed, roleOf }: Deps) =>
  organization({
    roles: Object.fromEntries(ORG_ROLES.map((role) => [role, libraryRole(role)])),
    // Its bookings and ledger must outlive it, so closing an organization is not a button yet.
    disableOrganizationDeletion: true,
    sendInvitationEmail: ({ email, role, organization: org, inviter, id }) =>
      sendMail({
        to: email,
        subject: `Join ${org.name} on Kataar`,
        text: [
          `${inviter.user.name || inviter.user.email} asked you to join ${org.name} as ${role.replaceAll('_', ' ')}.`,
          `See the invitation:\n${webUrl}/invitations/${id}`,
          `It works for 2 days, and only for this email address.\nIf you do not know ${org.name}, ignore this email.`,
        ].join('\n\n'),
      }),
    organizationHooks: {
      beforeCreateOrganization: async ({ organization: org }) => {
        assertSettings(org);
        if (org.slug === undefined || storeSlugProblem(org.slug) !== null) {
          throw refusal(
            'STORE_ADDRESS_NOT_ALLOWED',
            'Use 3 to 40 lowercase letters, digits and dashes. Some words are kept for Kataar.',
          );
        }
      },
      beforeUpdateOrganization: async ({ organization: org }) => {
        assertSettings(org);
        if (org.slug !== undefined) {
          throw refusal(
            'STORE_ADDRESS_IS_FIXED',
            'A store address cannot change: buyers already have links to it',
          );
        }
      },
      beforeCreateInvitation: async ({ invitation }) => assertOneRole(invitation.role),
      // Otherwise someone about to be removed could invite a second mailbox of their own and walk back in.
      beforeAcceptInvitation: async ({ invitation, organization: org }) => {
        const inviter = await roleOf(invitation.inviterId, org.id);
        const mayInvite =
          inviter !== undefined && isOrgRole(inviter) && can(inviter, PERMISSION.TEAM_MANAGE);
        if (!mayInvite || (invitation.role === ORG_ROLE.OWNER && inviter !== ORG_ROLE.OWNER)) {
          throw refusal(
            AUTH_ERROR.INVITATION_NOT_FOUND,
            'Whoever sent this invitation may no longer give that role',
          );
        }
      },
      beforeUpdateMemberRole: async ({ newRole }) => assertOneRole(newRole),

      afterCreateOrganization: ({ organization: org, user }) =>
        audit(org.id, {
          actor: { type: AUDIT_ACTOR_TYPE.USER, id: user.id },
          action: AUDIT_ACTION.ORGANIZATION_CREATED,
          target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: org.id },
        }),
      afterUpdateOrganization: async ({ organization: org, user }) => {
        if (!org) {
          return;
        }
        await audit(org.id, {
          actor: { type: AUDIT_ACTOR_TYPE.USER, id: user.id },
          action: AUDIT_ACTION.ORGANIZATION_UPDATED,
          target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: org.id },
          metadata: { name: org.name },
        });
        await renamed(org.id);
      },
      afterAddMember: ({ member, organization: org }) =>
        audit(org.id, memberAdded(whoeverAsked(), member)),
      afterAcceptInvitation: ({ member, user, organization: org }) =>
        audit(org.id, memberAdded({ type: AUDIT_ACTOR_TYPE.USER, id: user.id }, member)),
      afterRemoveMember: ({ member, organization: org }) =>
        audit(org.id, memberRemoved(whoeverAsked(), member.id, member.userId)),
      afterUpdateMemberRole: ({ member, previousRole, organization: org }) =>
        audit(org.id, {
          actor: whoeverAsked(),
          action: AUDIT_ACTION.MEMBER_ROLE_UPDATED,
          target: { type: AUDIT_TARGET_TYPE.MEMBER, id: member.id },
          metadata: { userId: member.userId, from: previousRole, to: member.role },
        }),
      afterCreateInvitation: ({ invitation, inviter, organization: org }) =>
        audit(org.id, {
          actor: { type: AUDIT_ACTOR_TYPE.USER, id: inviter.id },
          action: AUDIT_ACTION.INVITATION_CREATED,
          target: { type: AUDIT_TARGET_TYPE.INVITATION, id: invitation.id },
          metadata: { email: invitation.email, role: invitation.role },
        }),
      afterCancelInvitation: ({ invitation, cancelledBy, organization: org }) =>
        audit(org.id, {
          actor: { type: AUDIT_ACTOR_TYPE.USER, id: cancelledBy.id },
          action: AUDIT_ACTION.INVITATION_CANCELLED,
          target: { type: AUDIT_TARGET_TYPE.INVITATION, id: invitation.id },
          metadata: { email: invitation.email },
        }),
    },
  });

const memberAdded = (
  actor: AuditActor,
  member: { id: string; userId: string; role: string },
): AuditEventInput => ({
  actor,
  action: AUDIT_ACTION.MEMBER_ADDED,
  target: { type: AUDIT_TARGET_TYPE.MEMBER, id: member.id },
  metadata: { userId: member.userId, role: member.role },
});

export const memberRemoved = (
  actor: AuditActor,
  memberId: string,
  userId: string,
): AuditEventInput => ({
  actor,
  action: AUDIT_ACTION.MEMBER_REMOVED,
  target: { type: AUDIT_TARGET_TYPE.MEMBER, id: memberId },
  metadata: { userId },
});

/** The library does not tell every hook who made the request, but its request context knows. */
const whoeverAsked = (): AuditActor => {
  const id = tryGetCurrentAuthEndpointContext()?.context.session?.user.id;
  return id ? { type: AUDIT_ACTOR_TYPE.USER, id } : { type: AUDIT_ACTOR_TYPE.SYSTEM };
};

/** The library also accepts its own default roles and several at once; a person here has one of ours. */
const assertOneRole = (role: string): void => {
  if (!isOrgRole(role)) {
    throw refusal('ROLE_NOT_FOUND', `Choose one role: ${ORG_ROLES.join(', ')}`);
  }
};

const assertSettings = ({
  name,
  logo,
  metadata,
}: {
  name?: string;
  logo?: string | null;
  metadata?: unknown;
}): void => {
  if (name !== undefined && (name.trim() === '' || name.length > MAX_ORGANIZATION_NAME)) {
    throw refusal('NAME_NOT_ALLOWED', `Use a name of 1 to ${MAX_ORGANIZATION_NAME} characters`);
  }
  if (logo != null || metadata != null) {
    throw refusal('NOT_SUPPORTED', 'Only the name can be set');
  }
};

const refusal = (code: string, message: string) => new APIError('BAD_REQUEST', { code, message });
