'use client';
import { useEffect, useState } from 'react';
import { DELIVERY_STATE } from '@kataar/shared';
import { useApiList } from '@/common/hooks/use-api-list';
import { REFRESH_MS } from '@/common/hooks/use-api-query';
import { deliveriesQuery } from '@/modules/settings/services/webhooks-api';
import type { Delivery } from '@/modules/settings/types/services';

/** Someone who just sent something is watching for the answer. */
const WATCHING_REFRESH_MS = 3_000;
const WATCHING_MS = 30_000;

const hasWaiting = (page: { data: Delivery[] } | undefined): boolean =>
  page?.data.some(({ state }) => state === DELIVERY_STATE.WAITING) ?? false;

export const useDeliveries = (webhookId: string, showsOnlyFailed: boolean) => {
  const [sentAt, setSentAt] = useState<number | null>(null);
  const refreshMs = sentAt === null ? REFRESH_MS : WATCHING_REFRESH_MS;
  const list = useApiList(
    deliveriesQuery(webhookId, showsOnlyFailed ? DELIVERY_STATE.FAILED : null),
    { refetchInterval: (firstPage) => hasWaiting(firstPage) && refreshMs },
  );
  const { reload } = list;

  useEffect(() => {
    if (sentAt === null) {
      return;
    }
    const timer = setTimeout(() => setSentAt(null), WATCHING_MS);
    return () => clearTimeout(timer);
  }, [sentAt]);

  const sendAndWatch = async (send: () => Promise<Delivery>) => {
    await send();
    setSentAt(Date.now());
    await reload();
  };
  return { list, deliveries: list.pages.flatMap(({ data }) => data), sendAndWatch };
};
