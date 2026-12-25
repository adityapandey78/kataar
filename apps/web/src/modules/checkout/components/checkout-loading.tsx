import type { CSSProperties } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Loading, LoadError } from '@/common/components/waiting';
import { MOOD } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { DIM } from '@/modules/checkout/components/checkout-frame';
import { ProblemNotice } from '@/modules/checkout/components/problem-notice';
import type { CheckoutLoadingProps } from '@/modules/checkout/types/components';
import type { Problem } from '@/modules/checkout/types/helpers';

const UNREACHABLE: Problem = {
  title: 'We cannot reach Kataar right now',
  text: 'If you are holding tickets, they stay held until your time runs out. This page keeps trying by itself.',
  mark: MOOD.PATIENCE,
};

/** Until the order is known. No ticket, no button and no clock: a buyer must not think that any of them is broken. */
export const CheckoutLoading = ({
  storeSlug,
  refused,
  unknown,
  onAskWho,
  unreachable,
}: CheckoutLoadingProps) => {
  return (
    <div
      className="ambient mx-auto max-w-[84rem] px-5 pt-24 lg:px-10 lg:pt-32"
      style={{ '--glow': DIM } as CSSProperties}
    >
      {refused && (
        <ProblemNotice
          storeSlug={storeSlug}
          problem={refused}
          action={<ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>}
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
