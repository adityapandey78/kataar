import type { Told } from '@/common/types/components';
import type { CheckoutScreenProps } from '@/modules/checkout/types/checkout';

/** Why it does not go on. `signIn`: only signing in again helps. */
export type Problem = Told & { signIn?: boolean };

export type CheckoutState = CheckoutScreenProps['state'];
