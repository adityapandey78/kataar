import type { GreetingInvitation, Json } from '@kataar/shared';

export interface GreetingLink {
  invitation: Json<GreetingInvitation> | null;
  /** The link is over, and stays so. What only failed to load is asked for again. */
  refusal: string | null;
  answeredAt: number;
}
