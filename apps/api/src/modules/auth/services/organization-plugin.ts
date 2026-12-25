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
  roleHasPermission,
  isOrgRole,
  MAX_ORGANIZATION_NAME,
  ORG_ROLE,
  ORG_ROLES,
  type OrgRole,
  PERMISSION,
  storeSlugProblem,
} from '@kataar/shared';
import type { AuditActor, AuditEventInput } from '@/common/types/audit.js';
import { invitationMail } from '@/modules/auth/helpers/mails.js';
import type {
  OrganizationPluginDeps,
  OrganizationSettings,
} from '@/modules/auth/types/services.js';

// The API key plugin asks for its own permission on top of ours.
const accessControl = createAccessControl({
  ...defaultStatements,
  apiKey: ['create', 'read', 'update', 'delete'],
});

/** Our permissions in the library's terms, so its own routes follow the same table as ours. */
const toLibraryRole = (role: OrgRole) =>
  accessControl.newRole({
    organization: roleHasPermission(role, PERMISSION.ORGANIZATION_UPDATE) ? ['update'] : [],
    member: roleHasPermission(role, PERMISSION.TEAM_MANAGE) ? ['create', 'update', 'delete'] : [],
    invitation: roleHasPermission(role, PERMISSION.TEAM_MANAGE) ? ['create', 'cancel'] : [],
    apiKey: roleHasPermission(role, PERMISSION.API_KEY_MANAGE)
      ? ['create', 'read', 'update', 'delete']
      : [],
  });

/** Organizations, their members and invitations: our roles, our limits, and an audit event for every change. */
export const organizationPlugin = ({
  webUrl,
  sendMail,
  recordAudit,
  onRenamed,
  findRole,
}: OrganizationPluginDeps) =>
  organization({
    roles: Object.fromEntries(ORG_ROLES.map((role) => [role, toLibraryRole(role)])),
    // Its bookings and ledger must outlive it, so closing an organization is not a button yet.
    disableOrganizationDeletion: true,
    sendInvitationEmail: (invitation) => sendMail(invitationMail(webUrl, invitation)),
    organizationHooks: {
      beforeCreateOrganization: async ({ organization: org }) => assertNewOrganization(org),
      beforeUpdateOrganization: async ({ organization: org }) => assertOrganizationUpdate(org),
      beforeCreateInvitation: async ({ invitation }) => assertOneRole(invitation.role),
      beforeAcceptInvitation: async ({ invitation, organization: org }) =>
        assertMayInvite(await findRole(invitation.inviterId, org.id), invitation.role),
      beforeUpdateMemberRole: async ({ newRole }) => assertOneRole(newRole),

      afterCreateOrganization: ({ organization: org, user }) =>
        recordAudit(org.id, {
          actor: toUserActor(user.id),
          action: AUDIT_ACTION.ORGANIZATION_CREATED,
          target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: org.id },
        }),
      afterUpdateOrganization: async ({ organization: org, user }) => {
        if (!org) {
          return;
        }
        await recordAudit(org.id, {
          actor: toUserActor(user.id),
          action: AUDIT_ACTION.ORGANIZATION_UPDATED,
          target: { type: AUDIT_TARGET_TYPE.ORGANIZATION, id: org.id },
          metadata: { name: org.name },
        });
        await onRenamed(org.id);
      },
      afterAddMember: ({ member, organization: org }) =>
        recordAudit(org.id, memberAddedEvent(findCurrentActor(), member)),
      afterAcceptInvitation: ({ member, user, organization: org }) =>
        recordAudit(org.id, memberAddedEvent(toUserActor(user.id), member)),
      afterRemoveMember: ({ member, organization: org }) =>
        recordAudit(org.id, memberRemovedEvent(findCurrentActor(), member.id, member.userId)),
      afterUpdateMemberRole: ({ member, previousRole, organization: org }) =>
        recordAudit(org.id, {
          actor: findCurrentActor(),
          action: AUDIT_ACTION.MEMBER_ROLE_UPDATED,
          target: { type: AUDIT_TARGET_TYPE.MEMBER, id: member.id },
          metadata: { userId: member.userId, from: previousRole, to: member.role },
        }),
      afterCreateInvitation: ({ invitation, inviter, organization: org }) =>
        recordAudit(org.id, {
          actor: toUserActor(inviter.id),
          action: AUDIT_ACTION.INVITATION_CREATED,
          target: { type: AUDIT_TARGET_TYPE.INVITATION, id: invitation.id },
          metadata: { email: invitation.email, role: invitation.role },
        }),
      afterCancelInvitation: ({ invitation, cancelledBy, organization: org }) =>
        recordAudit(org.id, {
          actor: toUserActor(cancelledBy.id),
          action: AUDIT_ACTION.INVITATION_CANCELLED,
          target: { type: AUDIT_TARGET_TYPE.INVITATION, id: invitation.id },
          metadata: { email: invitation.email },
        }),
    },
  });

const memberAddedEvent = (
  actor: AuditActor,
  member: { id: string; userId: string; role: string },
): AuditEventInput => ({
  actor,
  action: AUDIT_ACTION.MEMBER_ADDED,
  target: { type: AUDIT_TARGET_TYPE.MEMBER, id: member.id },
  metadata: { userId: member.userId, role: member.role },
});

export const memberRemovedEvent = (
  actor: AuditActor,
  memberId: string,
  userId: string,
): AuditEventInput => ({
  actor,
  action: AUDIT_ACTION.MEMBER_REMOVED,
  target: { type: AUDIT_TARGET_TYPE.MEMBER, id: memberId },
  metadata: { userId },
});

const toUserActor = (id: string): AuditActor => ({ type: AUDIT_ACTOR_TYPE.USER, id });

/** The library does not tell every hook who made the request, but its request context knows. */
const findCurrentActor = (): AuditActor => {
  const id = tryGetCurrentAuthEndpointContext()?.context.session?.user.id;
  return id ? toUserActor(id) : { type: AUDIT_ACTOR_TYPE.SYSTEM };
};

/** The library also accepts its own default roles and several at once; a person here has one of ours. */
const assertOneRole = (role: string): void => {
  if (!isOrgRole(role)) {
    throw refusal('ROLE_NOT_FOUND', `Choose one role: ${ORG_ROLES.join(', ')}`);
  }
};

/** Otherwise someone about to be removed could invite a second mailbox of their own and walk back in. */
const assertMayInvite = (inviterRole: string | undefined, invitedRole: string | null): void => {
  const isTeamManager =
    inviterRole !== undefined &&
    isOrgRole(inviterRole) &&
    roleHasPermission(inviterRole, PERMISSION.TEAM_MANAGE);
  const mayGiveRole = invitedRole !== ORG_ROLE.OWNER || inviterRole === ORG_ROLE.OWNER;
  if (!isTeamManager || !mayGiveRole) {
    throw refusal(
      AUTH_ERROR.INVITATION_NOT_FOUND,
      'Whoever sent this invitation may no longer give that role',
    );
  }
};

const assertNewOrganization = (settings: OrganizationSettings): void => {
  assertSettings(settings);
  if (settings.slug === undefined || storeSlugProblem(settings.slug) !== null) {
    throw refusal(
      'STORE_ADDRESS_NOT_ALLOWED',
      'Use 3 to 40 lowercase letters, digits and dashes. Some words are kept for Kataar.',
    );
  }
};

const assertOrganizationUpdate = (settings: OrganizationSettings): void => {
  assertSettings(settings);
  if (settings.slug !== undefined) {
    throw refusal(
      'STORE_ADDRESS_IS_FIXED',
      'A store address cannot change: buyers already have links to it',
    );
  }
};

const assertSettings = ({ name, logo, metadata }: OrganizationSettings): void => {
  if (name !== undefined && (name.trim() === '' || name.length > MAX_ORGANIZATION_NAME)) {
    throw refusal('NAME_NOT_ALLOWED', `Use a name of 1 to ${MAX_ORGANIZATION_NAME} characters`);
  }
  if (logo != null || metadata != null) {
    throw refusal('NOT_SUPPORTED', 'Only the name can be set');
  }
};

const refusal = (code: string, message: string) => new APIError('BAD_REQUEST', { code, message });
