import type { ReadonlyRequestCookies } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import { SIDE, type Side, SIDE_COOKIE } from '@kataar/demo';
import { SEEN_COOKIE, STRIP_CLOSED_COOKIE } from '@/modules/demo/constants/demo';
import type { NoticeProps } from '@/modules/demo/types/demo';

const SIDES: Side[] = Object.values(SIDE);

/** Whoever came in by no door is told what a buyer is told. */
export const readNotice = (cookies: Pick<ReadonlyRequestCookies, 'get'>): NoticeProps => {
  const chosen = cookies.get(SIDE_COOKIE)?.value;
  const seen = cookies.get(SEEN_COOKIE)?.value.split('.') ?? [];
  return {
    side: SIDES.find((side) => side === chosen) ?? SIDE.BUYER,
    seen: SIDES.filter((side) => seen.includes(side)),
    isStripClosed: cookies.get(STRIP_CLOSED_COOKIE) !== undefined,
  };
};
