'use client';
import { GROUP_EVENTS_BY, MINUTE_MS, PERMISSION, SHOW_LIST } from '@kataar/shared';
import { useAccount } from '@/common/hooks/use-account';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { moneyQuery, ordersQuery, showsQuery } from '@/common/services/sales';
import { teamQuery } from '@/common/services/team';
import type { QueryDefinition } from '@/common/types/hooks';
import { isAnswered } from '@/modules/dashboard/helpers/blocks';
import type { Block } from '@/modules/dashboard/types/hooks';

const MAX_ORDERS = 5;

const OFTEN_MS = 20_000;
/** Coming back to the tab asks for it at once. */
const SELDOM_MS = 5 * MINUTE_MS;

const useBlock = <T>(
  what: string,
  query: QueryDefinition<T> | null,
  refetchInterval = SELDOM_MS,
): Block<T | null> => {
  const { data, error, reload } = useApiQuery(query, { refetchInterval });
  return { what, data, error, reload };
};

export const useToday = () => {
  const { can } = useAccount();
  const canReadOrders = can(PERMISSION.ORDER_READ);
  const upcoming = useBlock(
    'your next events',
    showsQuery(SHOW_LIST.UPCOMING, { group: GROUP_EVENTS_BY.SERIES }),
    OFTEN_MS,
  );
  const orders = useBlock(
    'your latest orders',
    canReadOrders ? ordersQuery({ limit: MAX_ORDERS }) : null,
    OFTEN_MS,
  );
  const money = useBlock('your money', canReadOrders ? moneyQuery : null);
  const refusedRefunds = useBlock(
    'what needs you',
    canReadOrders ? ordersQuery({ refundRefused: 'true', limit: MAX_ORDERS }) : null,
  );
  const drafts = useBlock(
    'what needs you',
    showsQuery(SHOW_LIST.DRAFT, { group: GROUP_EVENTS_BY.SERIES }),
  );
  const team = useBlock('what needs you', can(PERMISSION.TEAM_MANAGE) ? teamQuery : null);
  const shows = upcoming.data?.shows;
  const past = useBlock(
    'your next events',
    shows?.length === 0 ? showsQuery(SHOW_LIST.OVER, { limit: 1 }) : null,
  );

  const blocks = [upcoming, orders, money, refusedRefunds, drafts, team, past];
  return {
    upcoming,
    orders,
    money,
    refusedRefunds,
    drafts,
    team,
    failedBlocks: blocks.filter(({ error }) => error),
    // With nothing ahead, only the drafts and the past tell a new store from a quiet one
    isReady: (shows?.length ? [upcoming] : [upcoming, drafts, past]).every(isAnswered),
    hasNoEvents: [upcoming, drafts, past].every(({ data }) => data?.shows.length === 0),
  };
};
