import type { CSSProperties } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Loading, LoadError } from '@/common/components/waiting';
import { MOOD } from '@/common/constants/moods';
import { DIM } from '@/modules/checkout/components/checkout-frame';
import { ProblemNotice } from '@/modules/checkout/components/problem-notice';
import type { Problem } from '@/modules/checkout/helpers/says';

const UNREACHABLE: Problem = {
  title: 'We cannot reach Kataar right now',
  text: 'If you are holding tickets, they stay held until your time runs out. This page keeps trying by itself.',
  mark: MOOD.PATIENCE,
};

interface Props {
  storeSlug: string;
  /** Why there is no such order for this person. */
  refused: Problem | null;
  /** Why it could not be found out who they are. */
  unknown: string | null;
  onAskWho(): Promise<void>;
  /** The order did not come, and is being asked for again and again. */
  unreachable: boolean;
}

/** Until the order is known. No ticket, no button and no clock: a buyer must not think that any of them is broken. */
export const CheckoutLoading = ({ storeSlug, refused, unknown, onAskWho, unreachable }: Props) => {
  return (
    <div
      className="ambient mx-auto max-w-[84rem] px-5 pt-24 lg:px-10 lg:pt-32"
      style={{ '--glow': DIM } as CSSProperties}
    >
      {refused && (
        <ProblemNotice
          storeSlug={storeSlug}
          problem={refused}
          action={<ButtonLink href="/tickets">My tickets</ButtonLink>}
        />
      )}
      {!refused && unknown && <LoadError onRetry={onAskWho}>{unknown}</LoadError>}
      {!refused && !unknown && unreachable && (
        <ProblemNotice storeSlug={storeSlug} problem={UNREACHABLE} />
      )}
      {!refused && !unknown && <Loading what="your order" />}
    </div>
  );
};
