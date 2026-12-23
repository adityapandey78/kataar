import type { CSSProperties } from 'react';
import { Notice } from '@/common/components/notice';
import { ActionLink } from '@/common/components/text-button';
import { Loading, LoadError } from '@/common/components/waiting';
import { DIM } from '@/modules/checkout/components/checkout-frame';

interface Props {
  storeSlug: string;
  /** Why there is no such order for this person. */
  refused: string | null;
  /** Why it could not be found out who they are. */
  unknown: string | null;
  onAskWho(): Promise<void>;
  /** The order did not come, and is being asked for again and again. */
  unreachable: boolean;
}

/** Until the order is known. No ticket, no button and no clock: a buyer must not think that any of them is broken. */
export function CheckoutLoading({ storeSlug, refused, unknown, onAskWho, unreachable }: Props) {
  return (
    <div className="ambient mx-auto max-w-[84rem] px-5 pt-24 lg:px-10 lg:pt-32" style={{ '--glow': DIM } as CSSProperties}>
      {refused && (
        <>
          <Notice error>{refused}</Notice>
          <ActionLink href={`/${storeSlug}`} className="mt-4">
            See what this store has on
          </ActionLink>
        </>
      )}
      {!refused && unknown && <LoadError onRetry={onAskWho}>{unknown}</LoadError>}
      {!refused && !unknown && unreachable && <Notice error>We cannot reach Kataar right now. This page keeps trying.</Notice>}
      {!refused && !unknown && <Loading what="your order" />}
    </div>
  );
}
