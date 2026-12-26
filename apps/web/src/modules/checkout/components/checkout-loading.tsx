import type { CSSProperties } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Loading, LoadError } from '@/common/components/waiting';
import { DIMMED_GLOW } from '@/common/constants/looks';
import { MOOD } from '@/common/constants/moods';
import { ROUTE } from '@/common/constants/routes';
import { ProblemNotice } from '@/modules/checkout/components/problem-notice';
import type { CheckoutLoadingProps } from '@/modules/checkout/types/components';
import type { Problem } from '@/modules/checkout/types/helpers';

const UNREACHABLE: Problem = {
  title: 'We cannot reach Kataar right now',
  text: 'If you are holding tickets, they stay held until your time runs out. This page keeps trying by itself.',
  icon: MOOD.PATIENCE,
};

/** No ticket, no button and no clock: a buyer must not think that any of them is broken. */
export const CheckoutLoading = (props: CheckoutLoadingProps) => (
  <div
    className="ambient mx-auto max-w-[84rem] px-5 pt-24 lg:px-10 lg:pt-32"
    style={{ '--glow': DIMMED_GLOW } as CSSProperties}
  >
    <LoadingContent {...props} />
  </div>
);

const LoadingContent = ({
  storeSlug,
  orderProblem,
  signInError,
  onRetrySignIn,
  isUnreachable,
}: CheckoutLoadingProps) => {
  if (orderProblem) {
    return (
      <ProblemNotice
        storeSlug={storeSlug}
        problem={orderProblem}
        action={<ButtonLink href={ROUTE.MY_TICKETS}>My tickets</ButtonLink>}
      />
    );
  }
  if (signInError) {
    return <LoadError onRetry={onRetrySignIn}>{signInError}</LoadError>;
  }
  return (
    <>
      {isUnreachable && <ProblemNotice storeSlug={storeSlug} problem={UNREACHABLE} />}
      <Loading what="your order" />
    </>
  );
};
