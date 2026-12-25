import type {
  ApiKeyList,
  AuditLog,
  Json,
  OrganizerProfile,
  WebhookDelivery,
  WebhookEvent,
  WebhookView,
} from '@kataar/shared';

export type ApiKey = Json<ApiKeyList>['data'][number];

export type Activity = Json<AuditLog>;

export type Entry = Activity['data'][number];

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
