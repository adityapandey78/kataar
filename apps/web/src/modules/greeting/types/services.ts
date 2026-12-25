import type { GreetingInvitation, Json } from '@kataar/shared';

export interface Link {
  invitation: Json<GreetingInvitation> | null;
  /** The link is over, and stays so. What only failed to load is asked for again. */
  refusal: string | null;
  /** When. It tells two answers apart that say the same. */
  answered: number;
}
