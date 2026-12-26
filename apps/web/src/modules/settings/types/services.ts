import type {
  ApiKeyList,
  AuditLog,
  Json,
  OrganizerProfile,
  WebhookDelivery,
  WebhookEvent,
  WebhookView,
} from '@kataar/shared';
import type { passkeysQuery } from '@/common/services/passkeys';

export type ApiKey = Json<ApiKeyList>['data'][number];

export type Activity = Json<AuditLog>;

export type ActivityEntry = Activity['data'][number];

export type Webhook = Json<WebhookView>;

export type Delivery = Json<WebhookDelivery>;

export interface WebhookValues {
  url: string;
  events: WebhookEvent[];
}

export type ProfileAnswer = { profile: OrganizerProfile | null };

export interface Session {
  token: string;
  userAgent: string | null;
  updatedAt: string;
}

export interface Device extends Session {
  isCurrent: boolean;
}

export type Passkey = Awaited<ReturnType<ReturnType<typeof passkeysQuery>['fetch']>>[number];
